import pytest

from app.analysis.contract import Prediction
from app.analysis.rules import assign_level
from app.recommendations.predefined import WARNING_TEXT, recommend


def P(uncertainty=None, **probs):
    return Prediction(probs, uncertainty)


@pytest.mark.parametrize("pred,level,top", [
    (P(mel=0.30, nv=0.25, bkl=0.25, df=0.20), "alto", "mel"),
    (P(akiec=0.40, nv=0.39, bkl=0.21), "alto", "akiec"),
    (P(nv=0.70, mel=0.30), "bajo", "nv"),
    (P(nv=0.69, mel=0.31), "medio", "nv"),
    (P(mel=0.5, nv=0.5), "alto", "mel"),
    (P(nv=0.9, mel=0.1, uncertainty=0.3), "bajo", "nv"),
])
def test_table_7(pred, level, top):
    assert assign_level(pred, 0.70, None)[:2] == (level, top)


def test_near_tie_within_rounding_prefers_high_risk():
    assert assign_level(P(nv=0.5000001, bcc=0.4999999), 0.70, None)[:2] == ("alto", "bcc")


def test_confidence_at_threshold_after_rounding_is_bajo():
    level, top, conf = assign_level(P(nv=0.6999999999, mel=0.3000000001), 0.70, None)
    assert (level, top) == ("bajo", "nv") and conf == pytest.approx(0.70)


def test_returns_confidence_of_top_label():
    assert assign_level(P(mel=0.58, nv=0.42), 0.70, None) == ("alto", "mel", 0.58)


def test_uncertainty_threshold_demotes_bajo():
    assert assign_level(P(nv=0.9, mel=0.1, uncertainty=0.3), 0.70, 0.2)[0] == "medio"
    assert assign_level(P(nv=0.9, mel=0.1, uncertainty=0.1), 0.70, 0.2)[0] == "bajo"
    assert assign_level(P(nv=0.9, mel=0.1), 0.70, 0.2)[0] == "bajo"


# Tuned clinical thresholds (Phase 4): a flagged high-risk class escalates to alto
# even if it is not the argmax, which is the screening-sensitivity rule.

def test_flag_escalates_to_alto_when_not_top():
    pred = P(nv=0.45, mel=0.20, bkl=0.20, bcc=0.15)
    level, top, conf = assign_level(pred, 0.70, None, high_risk_flags={"mel": True})
    assert (level, top) == ("alto", "mel")
    assert conf == 0.20


def test_flag_picks_highest_probability_of_flagged():
    pred = P(nv=0.40, mel=0.18, bcc=0.15, akiec=0.12, bkl=0.15)
    level, top, _ = assign_level(pred, 0.70, None,
                                 high_risk_flags={"mel": True, "bcc": True, "akiec": True})
    assert (level, top) == ("alto", "mel")


def test_no_flags_keeps_table_7_behaviour():
    pred = P(nv=0.70, mel=0.30)
    level, top, _ = assign_level(pred, 0.70, None,
                                 high_risk_flags={"mel": False, "bcc": False, "akiec": False})
    assert (level, top) == ("bajo", "nv")


DISCLAIMER = "Esta orientación no es un diagnóstico médico y no reemplaza la evaluación de un profesional de la salud."


def test_messages_are_literal():
    assert recommend("alto") == ("Se recomienda consultar a un profesional de la salud a la brevedad. " + DISCLAIMER, "predefinida")
    assert recommend("medio") == ("El análisis no es concluyente. Se recomienda consultar a un profesional "
                                  "de la salud para una evaluación. " + DISCLAIMER, "predefinida")
    assert recommend("bajo") == ("No se observan señales de alerta en la imagen. Mantén el autoexamen y "
                                 "consulta si la lesión cambia de tamaño, forma o color, sangra o pica. "
                                 + DISCLAIMER, "predefinida")
    assert all(recommend(l)[0].endswith(DISCLAIMER) for l in ("bajo", "medio", "alto"))
    assert WARNING_TEXT == ("Acude a tu centro de salud (CESFAM o consulta médica). "
                            "Si tienes dudas, llama a Salud Responde: 600 360 7777.")
