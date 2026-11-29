import pytest

from app import config
from app.config import DEFAULT_MODEL, Settings

VARIABLES = ("DATABASE_URL", "DERMAPREV_MODEL", "DERMAPREV_CONFIDENCE_MIN",
             "DERMAPREV_UNCERTAINTY_MAX")


@pytest.fixture
def env_file(tmp_path, monkeypatch):
    for name in VARIABLES:
        monkeypatch.delenv(name, raising=False)
    path = tmp_path / ".env"
    monkeypatch.setattr(config, "ENV_FILE", path)
    return path


def test_env_file_values_are_loaded(env_file):
    env_file.write_text("# comentario\n"
                        "DATABASE_URL=sqlite:////tmp/otra.db\n"
                        "DERMAPREV_MODEL=paquete.modelo:Clase\n"
                        "DERMAPREV_CONFIDENCE_MIN=0.80\n"
                        "DERMAPREV_UNCERTAINTY_MAX=0.20\n", encoding="utf-8")
    assert Settings.from_env() == Settings(database_url="sqlite:////tmp/otra.db",
                                           model="paquete.modelo:Clase",
                                           confidence_min=0.80, uncertainty_max=0.20)


def test_environment_overrides_env_file(env_file, monkeypatch):
    env_file.write_text("DERMAPREV_CONFIDENCE_MIN=0.80\n", encoding="utf-8")
    monkeypatch.setenv("DERMAPREV_CONFIDENCE_MIN", "0.90")
    assert Settings.from_env().confidence_min == 0.90


def test_defaults_without_env_file(env_file):
    settings = Settings.from_env()
    assert (settings.model, settings.confidence_min) == (DEFAULT_MODEL, 0.70)


def test_name_without_value_in_env_file_is_ignored(env_file):
    env_file.write_text("DERMAPREV_CONFIDENCE_MIN\n", encoding="utf-8")
    assert Settings.from_env().confidence_min == 0.70
