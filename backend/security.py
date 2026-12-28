"""Senha, PIN, token e a dependência que diz quem é a usuária da requisição."""
from __future__ import annotations

import base64
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Annotated

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from config import get_settings
from database import get_db
from models import User

DbSession = Annotated[Session, Depends(get_db)]

_oauth2 = OAuth2PasswordBearer(tokenUrl="auth/login")


def _prepare(secret: str) -> bytes:
    # O bcrypt só olha os primeiros 72 bytes. Passar por SHA-256 antes evita que
    # duas senhas longas com o mesmo começo valham como a mesma senha.
    return base64.b64encode(hashlib.sha256(secret.encode("utf-8")).digest())


def hash_password(secret: str) -> str:
    return bcrypt.hashpw(_prepare(secret), bcrypt.gensalt()).decode("ascii")


def verify_password(secret: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(_prepare(secret), hashed.encode("ascii"))
    except ValueError:
        return False


def create_access_token(user_id: int) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expires_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def get_current_user(token: Annotated[str, Depends(_oauth2)], db: DbSession) -> User:
    settings = get_settings()
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Sessão inválida ou expirada.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp"]},
        )
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, ValueError) as exc:
        raise unauthorized from exc

    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
