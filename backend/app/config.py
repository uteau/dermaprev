import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import dotenv_values

BACKEND_DIR = Path(__file__).resolve().parents[1]
ENV_FILE = BACKEND_DIR.parent / ".env"
DEFAULT_DATABASE_URL = f"sqlite:///{BACKEND_DIR / 'data' / 'dermaprev.db'}"
DEFAULT_MODEL = "app.analysis.demo:DemoClassifier"


@dataclass(frozen=True)
class Settings:
    database_url: str
    model: str
    confidence_min: float
    uncertainty_max: float | None

    @classmethod
    def from_env(cls) -> "Settings":
        """Lee las variables del entorno y de .env; las del entorno tienen prioridad."""
        from_file = {k: v for k, v in dotenv_values(ENV_FILE).items() if v is not None}
        env = {**from_file, **os.environ}
        uncertainty = env.get("DERMAPREV_UNCERTAINTY_MAX")
        return cls(
            database_url=env.get("DATABASE_URL", DEFAULT_DATABASE_URL),
            model=env.get("DERMAPREV_MODEL", DEFAULT_MODEL),
            confidence_min=float(env.get("DERMAPREV_CONFIDENCE_MIN", "0.70")),
            uncertainty_max=float(uncertainty) if uncertainty else None,
        )
