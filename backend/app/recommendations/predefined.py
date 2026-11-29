"""Mensajes predefinidos por nivel (RF-08), copiados literalmente del reporte."""

from typing import Literal

from app.analysis.rules import Level

DISCLAIMER = (
    "Esta orientación no es un diagnóstico médico y no reemplaza la evaluación "
    "de un profesional de la salud."
)

WARNING_TEXT = (
    "Acude a tu centro de salud (CESFAM o consulta médica). "
    "Si tienes dudas, llama a Salud Responde: 600 360 7777."
)

MESSAGES: dict[Level, str] = {
    "bajo": (
        "No se observan señales de alerta en la imagen. Mantén el autoexamen y consulta "
        "si la lesión cambia de tamaño, forma o color, sangra o pica."
    ),
    "medio": (
        "El análisis no es concluyente. Se recomienda consultar a un profesional "
        "de la salud para una evaluación."
    ),
    "alto": "Se recomienda consultar a un profesional de la salud a la brevedad.",
}


def recommend(level: Level) -> tuple[str, Literal["predefinida"]]:
    """Mensaje para el nivel, terminado en el descargo, y su fuente."""
    return f"{MESSAGES[level]} {DISCLAIMER}", "predefinida"
