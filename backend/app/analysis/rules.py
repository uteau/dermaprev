"""Regla de niveles de orientación (Tabla 7 del informe)."""

from typing import Literal

from app.analysis.contract import HIGH_RISK, Prediction

Level = Literal["bajo", "medio", "alto"]

# Precisión con que se comparan las probabilidades; dentro de ella, dos valores empatan.
DECIMALS = 6


def assign_level(
    p: Prediction, confidence_min: float, uncertainty_max: float | None
) -> tuple[Level, str, float]:
    """Devuelve (nivel, etiqueta principal, confianza).

    La etiqueta principal es la de mayor probabilidad; en un empate gana la de
    `HIGH_RISK`, por ser el criterio más conservador.
    """
    rounded = {label: round(prob, DECIMALS) for label, prob in p.probabilities.items()}
    top = max(rounded, key=lambda label: (rounded[label], label in HIGH_RISK))
    confidence = rounded[top]

    if top in HIGH_RISK:
        return "alto", top, confidence
    uncertain = (
        uncertainty_max is not None and p.uncertainty is not None and p.uncertainty > uncertainty_max
    )
    if confidence >= round(confidence_min, DECIMALS) and not uncertain:
        return "bajo", top, confidence
    return "medio", top, confidence
