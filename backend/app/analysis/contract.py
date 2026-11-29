"""Contrato entre la aplicación y cualquier clasificador."""

import importlib
import math
from dataclasses import dataclass
from numbers import Real
from typing import Literal, Protocol

from PIL import Image

# Etiquetas HAM10000 (Tabla 7) con su nombre en pantalla.
LABELS: dict[str, str] = {
    "mel": "Melanoma",
    "bcc": "Carcinoma basocelular",
    "akiec": "Queratosis actínica o carcinoma intraepitelial",
    "nv": "Lunar (nevus)",
    "bkl": "Queratosis benigna",
    "df": "Dermatofibroma",
    "vasc": "Lesión vascular",
}
HIGH_RISK = {"mel", "bcc", "akiec"}
KINDS = ("demo", "provisional", "team")
SUM_TOLERANCE = 0.01


@dataclass(frozen=True)
class Prediction:
    probabilities: dict[str, float]   # una por etiqueta, suman 1 (± 0,01)
    uncertainty: float | None = None  # opcional, por ejemplo con MC Dropout


class Classifier(Protocol):
    name: str
    kind: Literal["demo", "provisional", "team"]

    def predict(self, image: Image.Image) -> Prediction: ...


class ModelError(Exception):
    """El clasificador no se pudo cargar o devolvió algo que no cumple el contrato."""


def load_classifier(path: str) -> Classifier:
    """Carga `módulo:Clase` (el valor de DERMAPREV_MODEL) y crea la instancia."""
    module_name, sep, class_name = path.partition(":")
    if not sep or not module_name or not class_name:
        raise ModelError(f"DERMAPREV_MODEL debe tener la forma módulo:Clase, no {path!r}.")
    try:
        module = importlib.import_module(module_name)
    except ImportError as e:
        raise ModelError(f"DERMAPREV_MODEL={path!r}: no se pudo importar {module_name!r} ({e}).") from e
    cls = getattr(module, class_name, None)
    if cls is None:
        raise ModelError(f"DERMAPREV_MODEL={path!r}: {module_name!r} no define {class_name!r}.")
    try:
        classifier = cls()
    except Exception as e:
        raise ModelError(f"DERMAPREV_MODEL={path!r}: no se pudo crear el clasificador ({e}).") from e
    if not isinstance(getattr(classifier, "name", None), str) or getattr(classifier, "kind", None) not in KINDS \
            or not callable(getattr(classifier, "predict", None)):
        raise ModelError(f"DERMAPREV_MODEL={path!r}: la clase no cumple el contrato Classifier.")
    return classifier


def run_classifier(c: Classifier, image: Image.Image) -> Prediction:
    """Ejecuta el clasificador y valida su salida. Completa con 0 las etiquetas que falten."""
    try:
        out = c.predict(image)
    except Exception as e:
        raise ModelError(f"El clasificador {getattr(c, 'name', '?')!r} falló: {type(e).__name__}") from e

    if not isinstance(out, Prediction):
        raise ModelError(f"Se esperaba Prediction y llegó {type(out).__name__}.")
    probs = out.probabilities
    if not isinstance(probs, dict) or not probs:
        raise ModelError("La predicción no trae probabilidades.")
    unknown = set(probs) - set(LABELS)
    if unknown:
        raise ModelError(f"Etiquetas desconocidas: {sorted(map(str, unknown))}.")
    for label, value in probs.items():
        if not _is_number(value) or not 0.0 <= value <= 1.0:
            raise ModelError(f"Probabilidad inválida para {label!r}: {value!r}.")
    total = math.fsum(probs.values())
    if abs(total - 1.0) > SUM_TOLERANCE:
        raise ModelError(f"Las probabilidades suman {total:.4f}, no 1.")
    u = out.uncertainty
    if u is not None and (not _is_number(u) or u < 0):
        raise ModelError(f"Incertidumbre inválida: {u!r}.")

    return Prediction(
        probabilities={label: float(probs.get(label, 0.0)) for label in LABELS},
        uncertainty=None if u is None else float(u),
    )


def _is_number(value: object) -> bool:
    return isinstance(value, Real) and not isinstance(value, bool) and math.isfinite(value)
