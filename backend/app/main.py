from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.orm import sessionmaker

from app.analysis.contract import load_classifier
from app.auth.routes import router as auth_router
from app.config import Settings
from app.db import make_engine
from app.history.routes import MAX_BODY
from app.history.routes import router as history_router
from app.limits import UploadLimit

GENERIC_VALIDATION = "Revisa los datos enviados."


async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    first = errors[0] if errors else {}
    detail = first.get("msg") if first.get("type") == "dermaprev" else GENERIC_VALIDATION
    return JSONResponse({"detail": detail}, status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    # Un DERMAPREV_MODEL inválido lanza ModelError y detiene el arranque.
    classifier = load_classifier(settings.model)
    app = FastAPI(title="DermaPrev API")
    app.state.classifier = classifier
    app.state.settings = settings
    app.state.engine = make_engine(settings.database_url)
    app.state.sessionmaker = sessionmaker(app.state.engine, expire_on_commit=False)
    app.add_exception_handler(RequestValidationError, validation_error)
    app.include_router(auth_router)
    app.include_router(history_router)
    app.add_middleware(UploadLimit, path="/api/analyses", max_body=MAX_BODY)
    return app
