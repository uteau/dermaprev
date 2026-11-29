import io
import os
import tempfile
import time
from pathlib import Path

import pytest
from PIL import Image
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.history.models import AnalysisRow
from app.images.validate import MAX_BYTES
from app.main import create_app
from conftest import register, upload

ASSETS = Path(__file__).parents[2] / "src" / "assets"


def test_create_list_get(logged_client):
    r = upload(logged_client, (ASSETS / "lesion-2.jpg").read_bytes())
    assert r.status_code == 201
    a = r.json()
    assert a["level"] == "alto" and a["top"]["name"] == "Melanoma"
    assert a["model"] == {"name": "demo", "kind": "demo"}
    assert a["recommendation"]["source"] == "predefinida"
    assert a["warning"] == {"shownAt": None, "confirmedAt": None}
    assert logged_client.get("/api/analyses").json() == [a]
    assert logged_client.get(f"/api/analyses/{a['id']}").json() == a


def test_analysis_shape(logged_client):
    a = upload(logged_client, (ASSETS / "lesion-1.jpg").read_bytes()).json()
    assert a["level"] == "bajo"
    assert a["top"] == {"label": "nv", "name": "Lunar (nevus)", "confidence": 0.84}
    probs = [p["probability"] for p in a["probabilities"]]
    assert len(probs) == 7 and probs == sorted(probs, reverse=True)
    assert a["probabilities"][0] == {"label": "nv", "name": "Lunar (nevus)", "probability": 0.84}
    assert a["uncertainty"] is None
    assert a["createdAt"].endswith("Z")
    assert a["recommendation"]["text"].startswith("No se observan señales de alerta")


def test_newest_first(logged_client, jpeg):
    ids = [upload(logged_client, jpeg).json()["id"] for _ in range(3)]
    assert [a["id"] for a in logged_client.get("/api/analyses").json()] == ids[::-1]


def test_requires_session(client, jpeg):
    assert upload(client, jpeg).status_code == 401
    assert client.get("/api/analyses").status_code == 401


def test_other_users_analysis_is_404(logged_client, jpeg):
    aid = upload(logged_client, jpeg).json()["id"]
    logged_client.post("/api/auth/logout")
    register(logged_client, email="leo@example.com")
    assert logged_client.get(f"/api/analyses/{aid}").status_code == 404
    assert logged_client.post(f"/api/analyses/{aid}/warning", json={"action": "shown"}).status_code == 404
    assert logged_client.get("/api/analyses").json() == []


def test_unknown_analysis_is_404(logged_client):
    r = logged_client.get("/api/analyses/no-existe")
    assert r.status_code == 404 and r.json() == {"detail": "No encontramos ese análisis."}


def test_warning_registration(logged_client):
    alto = upload(logged_client, (ASSETS / "lesion-2.jpg").read_bytes()).json()["id"]
    bajo = upload(logged_client, (ASSETS / "lesion-1.jpg").read_bytes()).json()["id"]
    for action in ("shown", "confirmed"):
        assert logged_client.post(f"/api/analyses/{alto}/warning", json={"action": action}).status_code == 204
    w = logged_client.get(f"/api/analyses/{alto}").json()["warning"]
    assert w["shownAt"] and w["confirmedAt"]
    assert logged_client.post(f"/api/analyses/{bajo}/warning", json={"action": "shown"}).status_code == 422


def test_warning_medio_is_shown_only(logged_client):
    medio = upload(logged_client, (ASSETS / "lesion-3.jpg").read_bytes()).json()
    assert medio["level"] == "medio"
    url = f"/api/analyses/{medio['id']}/warning"
    assert logged_client.post(url, json={"action": "shown"}).status_code == 204
    assert logged_client.post(url, json={"action": "confirmed"}).status_code == 422
    assert logged_client.post(url, json={"action": "otra"}).status_code == 422


def test_warning_keeps_first_time(logged_client, freezer):
    aid = upload(logged_client, (ASSETS / "lesion-2.jpg").read_bytes()).json()["id"]
    logged_client.post(f"/api/analyses/{aid}/warning", json={"action": "shown"})
    first = logged_client.get(f"/api/analyses/{aid}").json()["warning"]["shownAt"]
    freezer.tick(60)
    logged_client.post(f"/api/analyses/{aid}/warning", json={"action": "shown"})
    assert logged_client.get(f"/api/analyses/{aid}").json()["warning"]["shownAt"] == first


def test_bad_image_is_rejected(logged_client):
    assert upload(logged_client, b"no soy una imagen").status_code == 415


def test_small_image_is_422(logged_client):
    buf = io.BytesIO(); Image.new("RGB", (300, 300)).save(buf, "PNG")
    r = upload(logged_client, buf.getvalue(), "f.png", "image/png")
    assert r.status_code == 422 and r.json() == {"detail": "La foto debe medir al menos 512 × 512 píxeles."}


def test_missing_image_is_422(logged_client):
    r = logged_client.post("/api/analyses", data={"otra": "x"})
    assert r.status_code == 422 and r.json() == {"detail": "Revisa los datos enviados."}


def test_oversized_body_is_413_before_reading(logged_client):
    r = upload(logged_client, b"x" * (MAX_BYTES + 128 * 1024))
    assert r.status_code == 413 and r.json() == {"detail": "La foto pesa más de 5 MB."}


def test_oversized_chunked_body_is_413(logged_client):
    def chunks():
        boundary = b"--b\r\nContent-Disposition: form-data; name=\"image\"; filename=\"f.jpg\"\r\n\r\n"
        yield boundary
        for _ in range(6):
            yield b"x" * (1024 * 1024)
    r = logged_client.post("/api/analyses", content=chunks(),
                           headers={"content-type": "multipart/form-data; boundary=b"})
    assert r.status_code == 413


def test_model_failure_is_503_and_saves_nothing(logged_client, jpeg):
    class Broken:
        name, kind = "broken", "team"
        def predict(self, image): raise RuntimeError("x")
    logged_client.app.state.classifier = Broken()
    r = upload(logged_client, jpeg)
    assert r.status_code == 503 and r.json() == {"detail": "No pudimos analizar la foto. Inténtalo de nuevo."}
    assert logged_client.get("/api/analyses").json() == []


def test_hung_model_is_503(logged_client, jpeg, monkeypatch):
    class Hung:
        name, kind = "hung", "team"
        def predict(self, image): time.sleep(2)
    monkeypatch.setattr("app.history.routes.INFERENCE_TIMEOUT", 0.2)
    logged_client.app.state.classifier = Hung()
    assert upload(logged_client, jpeg).status_code == 503
    assert logged_client.get("/api/analyses").json() == []


def test_photo_never_reaches_disk(logged_client, settings, monkeypatch):
    noise = Image.frombytes("RGB", (1000, 800), os.urandom(1000 * 800 * 3))
    buf = io.BytesIO(); noise.save(buf, "PNG"); data = buf.getvalue()
    assert 1024 * 1024 < len(data) <= 5 * 1024 * 1024
    def fail(self): raise AssertionError("la foto pasó a disco")
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, "rollover", fail)
    assert upload(logged_client, data, "f.png", "image/png").status_code == 201
    assert data[1000:1100] not in Path(settings.database_url.removeprefix("sqlite:///")).read_bytes()


def test_deleting_account_deletes_analyses(logged_client, jpeg, settings):
    upload(logged_client, jpeg)
    logged_client.delete("/api/profile")
    with Session(create_engine(settings.database_url)) as s:
        assert s.scalar(select(func.count()).select_from(AnalysisRow)) == 0


def test_bad_model_path_stops_startup(settings):
    from dataclasses import replace
    from app.analysis.contract import ModelError
    with pytest.raises(ModelError, match="DERMAPREV_MODEL"):
        create_app(replace(settings, model="mal"))
