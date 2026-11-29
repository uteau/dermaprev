import re
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import AuthSession, User
from app.auth.security import (
    LOCKOUT, MAX_FAILED_LOGINS, SESSION_COOKIE, SESSION_IDLE,
    hash_password, hash_token, new_token, now, verify_password,
)
from app.db import get_session

router = APIRouter(prefix="/api")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
NOT_AUTHENTICATED = "Inicia sesión para continuar."
BAD_CREDENTIALS = "Correo o contraseña incorrectos."
LOCKED = "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo."

DbSession = Annotated[Session, Depends(get_session)]


def user_error(message: str) -> PydanticCustomError:
    """Error de validación cuyo mensaje se muestra tal cual en `detail`."""
    return PydanticCustomError("dermaprev", message)


def normalize_email(email: str) -> str:
    return email.strip().lower()


class RegisterIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str
    email: str
    password: str
    password_confirm: str = Field(alias="passwordConfirm")
    is_adult: bool = Field(alias="isAdult")
    consent: bool

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise user_error("Escribe tu nombre.")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = normalize_email(v)
        if not EMAIL_RE.match(v):
            raise user_error("Escribe un correo válido.")
        return v

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        if len(v) < 8 or not re.search(r"[^\W\d_]", v) or not re.search(r"\d", v):
            raise user_error("La contraseña debe tener al menos 8 caracteres, con letras y números.")
        return v

    @field_validator("is_adult")
    @classmethod
    def _adult(cls, v: bool) -> bool:
        if not v:
            raise user_error("DermaPrev es solo para personas mayores de 18 años.")
        return v

    @field_validator("consent")
    @classmethod
    def _consent(cls, v: bool) -> bool:
        if not v:
            raise user_error("Debes aceptar el consentimiento informado.")
        return v

    @model_validator(mode="after")
    def _confirm(self) -> "RegisterIn":
        if self.password != self.password_confirm:
            raise user_error("Las contraseñas no coinciden.")
        return self


def is_adult(birth: date, today: date) -> bool:
    """Mayoría de edad por fecha de calendario: cumple 18 el día de su cumpleaños."""
    years = today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))
    return years >= 18


class ProfilePatch(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str | None = None
    birth_date: date | None = Field(default=None, alias="birthDate")

    @field_validator("name")
    @classmethod
    def _name(cls, v: str | None) -> str:
        v = (v or "").strip()
        if not v:
            raise user_error("Escribe tu nombre.")
        return v

    @field_validator("birth_date")
    @classmethod
    def _birth_date(cls, v: date | None) -> date | None:
        if v is not None and not is_adult(v, now().date()):
            raise user_error("Debes ser mayor de 18 años.")
        return v


class LoginIn(BaseModel):
    email: str
    password: str


def user_out(user: User) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "birthDate": user.birth_date.isoformat() if user.birth_date else None,
    }


def start_session(db: Session, response: Response, user: User) -> None:
    token = new_token()
    db.add(AuthSession(token_hash=hash_token(token), user_id=user.id, last_seen_at=now()))
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax", path="/")


def current_user(
    db: DbSession,
    token: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> User:
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, NOT_AUTHENTICATED)
    auth = db.get(AuthSession, hash_token(token))
    t = now()
    if auth is None or t - auth.last_seen_at > SESSION_IDLE:
        if auth is not None:
            db.delete(auth)
            db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, NOT_AUTHENTICATED)
    auth.last_seen_at = t
    user = db.get(User, auth.user_id)
    db.commit()
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, NOT_AUTHENTICATED)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, response: Response, db: DbSession) -> dict:
    if db.scalar(select(User.id).where(User.email == body.email)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una cuenta con ese correo.")
    t = now()
    user = User(email=body.email, name=body.name, password_hash=hash_password(body.password),
                consent_at=t, created_at=t, failed_logins=0)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una cuenta con ese correo.")
    start_session(db, response, user)
    db.commit()
    return user_out(user)


@router.post("/auth/login")
def login(body: LoginIn, response: Response, db: DbSession) -> dict:
    user = db.scalar(select(User).where(User.email == normalize_email(body.email)))
    t = now()
    if user is not None and user.locked_until is not None and user.locked_until > t:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, LOCKED)
    if not verify_password(user.password_hash if user else None, body.password):
        if user is not None:
            user.failed_logins += 1
            if user.failed_logins >= MAX_FAILED_LOGINS:
                user.failed_logins = 0
                user.locked_until = t + LOCKOUT
            db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, BAD_CREDENTIALS)
    user.failed_logins = 0
    user.locked_until = None
    start_session(db, response, user)
    db.commit()
    return user_out(user)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    db: DbSession,
    token: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> None:
    if token:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == hash_token(token)))
        db.commit()
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="lax", path="/")


@router.get("/profile")
def get_profile(user: CurrentUser) -> dict:
    return user_out(user)


@router.patch("/profile")
def update_profile(body: ProfilePatch, user: CurrentUser, db: DbSession) -> dict:
    # Solo se cambian los campos enviados; el correo no se puede editar.
    if "name" in body.model_fields_set:
        user.name = body.name
    if "birth_date" in body.model_fields_set:
        user.birth_date = body.birth_date
    db.commit()
    return user_out(user)


@router.delete("/profile", status_code=status.HTTP_204_NO_CONTENT)
def delete_profile(response: Response, user: CurrentUser, db: DbSession) -> None:
    # Las sesiones (y los análisis, desde la tarea 5) se borran por ON DELETE CASCADE.
    db.delete(user)
    db.commit()
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="lax", path="/")
