import io
from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image

from app.config import Settings
from app.db import Base
from app.main import create_app

BACKEND = Path(__file__).resolve().parents[1]

VALID = {"name": "Ana Paz", "email": "Ana@Example.com", "password": "segura123",
         "passwordConfirm": "segura123", "isAdult": True, "consent": True}


def register(client, **overrides):
    return client.post("/api/auth/register", json={**VALID, **overrides})


def alembic_config(settings: Settings) -> Config:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "migrations"))
    cfg.set_main_option("sqlalchemy.url", settings.database_url)
    return cfg


@pytest.fixture(autouse=True)
def no_local_env_file(tmp_path, monkeypatch):
    """Las pruebas no dependen del .env de cada equipo."""
    monkeypatch.setattr("app.config.ENV_FILE", tmp_path / "sin.env")


@pytest.fixture
def settings(tmp_path):
    return Settings(database_url=f"sqlite:///{tmp_path / 'test.db'}",
                    model="app.analysis.demo:DemoClassifier",
                    confidence_min=0.70, uncertainty_max=None)


@pytest.fixture
def client(settings):
    app = create_app(settings)
    Base.metadata.create_all(app.state.engine)
    with TestClient(app) as c:
        yield c


@pytest.fixture
def logged_client(client):
    assert register(client).status_code == 201
    return client


def upload(client, data: bytes, filename: str = "foto.jpg", content_type: str = "image/jpeg"):
    return client.post("/api/analyses", files={"image": (filename, data, content_type)})


@pytest.fixture
def jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (512, 512), (120, 80, 60)).save(buf, "JPEG")
    return buf.getvalue()
