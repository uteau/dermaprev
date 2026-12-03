"""Rutas /api/analyses: subir una foto, ver el historial y registrar el aviso."""

import logging
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, File, HTTPException, Request, UploadFile, status
from pydantic import BaseModel
from sqlalchemy import select
from starlette.formparsers import MultiPartParser

from app.analysis.contract import LABELS, Classifier, ModelError, Prediction, run_classifier
from app.analysis.rules import assign_level
from app.auth.routes import CurrentUser, DbSession
from app.auth.security import now
from app.history.models import AnalysisRow
from app.images.validate import MAX_BYTES, ImageError, load_image
from app.recommendations.predefined import recommend

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/analyses")

# Margen para las cabeceras del multipart sobre el tamaño máximo de la foto.
MAX_BODY = MAX_BYTES + 64 * 1024
# Starlette pasa a disco las partes mayores de 1 MB; así la foto se queda en memoria.
MultiPartParser.spool_max_size = MAX_BODY + 1

# Segundos que se espera al clasificador; menos que los 20 s del navegador.
INFERENCE_TIMEOUT = 15.0
_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="classifier")

MODEL_FAILED = "No pudimos analizar la foto. Inténtalo de nuevo."
NOT_FOUND = "No encontramos ese análisis."


class WarningIn(BaseModel):
    action: Literal["shown", "confirmed"]


def iso(t: datetime | None) -> str | None:
    return None if t is None else t.isoformat().replace("+00:00", "Z")


def analysis_out(a: AnalysisRow) -> dict:
    probs = sorted(a.probabilities.items(), key=lambda kv: kv[1], reverse=True)
    return {
        "id": a.id,
        "createdAt": iso(a.created_at),
        "level": a.level,
        "top": {"label": a.top_label, "name": LABELS[a.top_label], "confidence": a.confidence},
        "probabilities": [{"label": k, "name": LABELS[k], "probability": v} for k, v in probs],
        "uncertainty": a.uncertainty,
        "recommendation": {"text": a.recommendation, "source": a.recommendation_source},
        "model": {"name": a.model_name, "kind": a.model_kind},
        "warning": {"shownAt": iso(a.warning_shown_at), "confirmedAt": iso(a.warning_confirmed_at)},
    }


def classify(classifier: Classifier, image) -> Prediction:
    future = _executor.submit(run_classifier, classifier, image)
    try:
        return future.result(timeout=INFERENCE_TIMEOUT)
    except FutureTimeout:
        future.cancel()
        raise ModelError(f"El clasificador {classifier.name!r} superó {INFERENCE_TIMEOUT} s.") from None


def _high_risk_flags(classifier: Classifier, prediction: Prediction) -> dict[str, bool] | None:
    """Ask the classifier for tuned-threshold risk flags, if it offers them.

    DemoClassifier has no calibrated thresholds, so the demo path keeps the
    pure Tabla 7 behaviour. TimmClassifier returns flags from thresholds.json.
    """
    provider = getattr(classifier, "high_risk_flags", None)
    if not callable(provider):
        return None
    try:
        return provider(prediction.probabilities)
    except Exception:  # a flag failure must not break the analysis
        log.exception("Falló high_risk_flags; se usa la regla por argmax")
        return None


def own_analysis(db: DbSession, user: CurrentUser, analysis_id: str) -> AnalysisRow:
    a = db.get(AnalysisRow, analysis_id)
    if a is None or a.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, NOT_FOUND)
    return a


# Síncrona (`def`): FastAPI la ejecuta en un hilo y la inferencia no bloquea el servidor.
@router.post("", status_code=status.HTTP_201_CREATED)
def create_analysis(
    request: Request, image: Annotated[UploadFile, File()], user: CurrentUser, db: DbSession
) -> dict:
    data = image.file.read(MAX_BYTES + 1)
    try:
        img = load_image(data)
    except ImageError as e:
        raise HTTPException(e.status, e.detail) from None
    finally:
        del data

    settings = request.app.state.settings
    classifier: Classifier = request.app.state.classifier
    try:
        prediction = classify(classifier, img)
    except ModelError:
        # El mensaje describe al clasificador, nunca la foto.
        log.exception("Falló el clasificador")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, MODEL_FAILED) from None

    level, top, confidence = assign_level(
        prediction,
        settings.confidence_min,
        settings.uncertainty_max,
        high_risk_flags=_high_risk_flags(classifier, prediction),
    )
    text, source = recommend(level)
    row = AnalysisRow(
        user_id=user.id, created_at=now(), level=level, top_label=top, confidence=confidence,
        uncertainty=prediction.uncertainty, probabilities=prediction.probabilities,
        recommendation=text, recommendation_source=source,
        model_name=classifier.name, model_kind=classifier.kind,
    )
    db.add(row)
    db.commit()
    return analysis_out(row)


@router.get("")
def list_analyses(user: CurrentUser, db: DbSession) -> list[dict]:
    rows = db.scalars(
        select(AnalysisRow)
        .where(AnalysisRow.user_id == user.id)
        .order_by(AnalysisRow.created_at.desc(), AnalysisRow.id)
    )
    return [analysis_out(a) for a in rows]


@router.get("/{analysis_id}")
def get_analysis(analysis_id: str, user: CurrentUser, db: DbSession) -> dict:
    return analysis_out(own_analysis(db, user, analysis_id))


@router.post("/{analysis_id}/warning", status_code=status.HTTP_204_NO_CONTENT)
def report_warning(analysis_id: str, body: WarningIn, user: CurrentUser, db: DbSession) -> None:
    a = own_analysis(db, user, analysis_id)
    if a.level == "bajo":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Este análisis no tiene aviso.")
    if body.action == "confirmed" and a.level != "alto":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            "Solo el aviso de riesgo alto se confirma.")
    t = now()
    # Se conserva la primera vez; confirmar implica que el aviso se mostró.
    a.warning_shown_at = a.warning_shown_at or t
    if body.action == "confirmed":
        a.warning_confirmed_at = a.warning_confirmed_at or t
    db.commit()
