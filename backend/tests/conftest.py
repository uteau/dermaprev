from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient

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
