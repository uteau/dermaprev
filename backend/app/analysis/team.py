"""Team-trained HAM10000 classifier (`kind = "team"`).

Thin, auditable facade over `app.analysis.timm_classifier.TimmClassifier` so the
gateway has a stable `módulo:Clase` entry point owned by the project, separate
from the reusable inference implementation. Behaviour (weights, preprocessing,
MC-Dropout, calibrated thresholds) lives in TimmClassifier; this class only
fixes the identity and version exposed to the UI.

Enable with:
    DERMAPREV_MODEL=app.analysis.team:TeamClassifier
"""

from __future__ import annotations

from PIL import Image

from app.analysis.contract import Prediction
from app.analysis.timm_classifier import TimmClassifier

VERSION = "ham10000-efficientnet-b0-v1"


class TeamClassifier:
    kind = "team"
    name = VERSION

    def __init__(self) -> None:
        self._impl = TimmClassifier()

    @property
    def thresholds_loaded(self) -> bool:
        return self._impl.thresholds_loaded

    def predict(self, image: Image.Image) -> Prediction:
        return self._impl.predict(image)

    def high_risk_flags(self, probabilities: dict[str, float]) -> dict[str, bool]:
        return self._impl.high_risk_flags(probabilities)
