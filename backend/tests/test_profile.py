import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.auth.models import AuthSession, User


def test_update_name_and_birth_date(logged_client):
    r = logged_client.patch("/api/profile", json={"name": " Ana María ", "birthDate": "1990-05-01"})
    assert r.status_code == 200
    assert r.json()["name"] == "Ana María" and r.json()["birthDate"] == "1990-05-01"
    assert logged_client.get("/api/profile").json()["name"] == "Ana María"


def test_email_cannot_be_changed(logged_client):
    logged_client.patch("/api/profile", json={"email": "otro@example.com"})
    assert logged_client.get("/api/profile").json()["email"] == "ana@example.com"


@pytest.mark.parametrize("body,detail", [
    ({"name": ""}, "Escribe tu nombre."),
    ({"birthDate": "2015-01-01"}, "Debes ser mayor de 18 años."),
    ({"birthDate": "2999-01-01"}, "Debes ser mayor de 18 años."),
    ({"birthDate": "31-12-1990"}, "Revisa los datos enviados."),
])
def test_invalid_profile_is_422_and_not_saved(logged_client, body, detail):
    r = logged_client.patch("/api/profile", json=body)
    assert r.status_code == 422 and r.json() == {"detail": detail}
    assert logged_client.get("/api/profile").json()["name"] == "Ana Paz"


def test_delete_account(logged_client, settings):
    assert logged_client.delete("/api/profile").status_code == 204
    assert logged_client.get("/api/profile").status_code == 401
    r = logged_client.post("/api/auth/login", json={"email": "ana@example.com", "password": "segura123"})
    assert r.status_code == 401
    with Session(create_engine(settings.database_url)) as s:
        assert s.scalar(select(func.count()).select_from(User)) == 0
        assert s.scalar(select(func.count()).select_from(AuthSession)) == 0
