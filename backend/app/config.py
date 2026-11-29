import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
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
        uncertainty = os.environ.get("DERMAPREV_UNCERTAINTY_MAX")
        return cls(
            database_url=os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL),
            model=os.environ.get("DERMAPREV_MODEL", DEFAULT_MODEL),
            confidence_min=float(os.environ.get("DERMAPREV_CONFIDENCE_MIN", "0.70")),
            uncertainty_max=float(uncertainty) if uncertainty else None,
        )
