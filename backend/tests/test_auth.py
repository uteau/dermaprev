from datetime import timedelta
from unittest.mock import ANY

import pytest
from alembic import command
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.auth.models import User
from conftest import VALID, alembic_config


def test_register_starts_session(client):
    r = client.post("/api/auth/register", json=VALID)
    assert r.status_code == 201
    assert r.json() == {"id": ANY, "name": "Ana Paz", "email": "ana@example.com", "birthDate": None}
    cookie = r.headers["set-cookie"].lower()
    assert "dermaprev_session=" in cookie and "httponly" in cookie and "samesite=lax" in cookie
    assert client.get("/api/profile").status_code == 200


@pytest.mark.parametrize("field,value,detail", [
    ("password", "solotexto", "La contraseña debe tener al menos 8 caracteres, con letras y números."),
    ("password", "12345678", "La contraseña debe tener al menos 8 caracteres, con letras y números."),
    ("password", "abc123", "La contraseña debe tener al menos 8 caracteres, con letras y números."),
    ("passwordConfirm", "otra1234", "Las contraseñas no coinciden."),
    ("consent", False, "Debes aceptar el consentimiento informado."),
    ("isAdult", False, "DermaPrev es solo para personas mayores de 18 años."),
    ("email", "no-es-correo", "Escribe un correo válido."),
    ("name", "   ", "Escribe tu nombre."),
])
def test_register_validation(client, field, value, detail):
    r = client.post("/api/auth/register", json={**VALID, field: value})
    assert r.status_code == 422 and r.json() == {"detail": detail}


def test_duplicate_email_is_409(client):
    client.post("/api/auth/register", json=VALID)
    r = client.post("/api/auth/register", json={**VALID, "email": "ANA@example.com"})
    assert r.status_code == 409 and r.json() == {"detail": "Ya existe una cuenta con ese correo."}


def test_consent_date_and_hash_are_stored(client, settings):
    client.post("/api/auth/register", json=VALID)
    with Session(create_engine(settings.database_url)) as s:
        user = s.scalars(select(User)).one()
    assert user.consent_at is not None
    assert user.password_hash.startswith("$argon2") and "segura123" not in user.password_hash


def test_login_errors_are_generic(client):
    client.post("/api/auth/register", json=VALID)
    client.post("/api/auth/logout")
    bad = client.post("/api/auth/login", json={"email": VALID["email"], "password": "incorrecta1"})
    none = client.post("/api/auth/login", json={"email": "x@example.com", "password": "incorrecta1"})
    assert bad.status_code == none.status_code == 401
    assert bad.json() == none.json() == {"detail": "Correo o contraseña incorrectos."}


def test_lockout_after_five_failures(client, freezer):
    client.post("/api/auth/register", json=VALID)
    client.post("/api/auth/logout")
    for _ in range(5):
        client.post("/api/auth/login", json={"email": VALID["email"], "password": "incorrecta1"})
    ok = {"email": VALID["email"], "password": "segura123"}
    r = client.post("/api/auth/login", json=ok)
    assert r.status_code == 429
    assert r.json() == {"detail": "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo."}
    freezer.tick(timedelta(minutes=15, seconds=1))
    assert client.post("/api/auth/login", json=ok).status_code == 200


def test_success_resets_failure_count(client):
    client.post("/api/auth/register", json=VALID)
    client.post("/api/auth/logout")
    ok = {"email": VALID["email"], "password": "segura123"}
    for _ in range(4):
        client.post("/api/auth/login", json={**ok, "password": "incorrecta1"})
    client.post("/api/auth/login", json=ok)
    client.post("/api/auth/login", json={**ok, "password": "incorrecta1"})
    assert client.post("/api/auth/login", json=ok).status_code == 200


def test_session_expires_after_60_idle_minutes(client, freezer):
    client.post("/api/auth/register", json=VALID)
    freezer.tick(timedelta(minutes=59))
    assert client.get("/api/profile").status_code == 200   # renueva
    freezer.tick(timedelta(minutes=59))
    assert client.get("/api/profile").status_code == 200
    freezer.tick(timedelta(minutes=61))
    assert client.get("/api/profile").status_code == 401


def test_logout_invalidates_token(client):
    client.post("/api/auth/register", json=VALID)
    token = client.cookies["dermaprev_session"]
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set("dermaprev_session", token)
    assert client.get("/api/profile").status_code == 401


def test_migrations_match_models(settings):
    command.upgrade(alembic_config(settings), "head")
    command.check(alembic_config(settings))  # falla si los modelos difieren de las migraciones


def test_migrations_create_database_folder(tmp_path):
    from dataclasses import replace

    from app.config import Settings
    db = tmp_path / "data" / "dermaprev.db"
    settings = replace(Settings.from_env(), database_url=f"sqlite:///{db}")
    command.upgrade(alembic_config(settings), "head")
    assert db.exists()
