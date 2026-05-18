from typing import Annotated

import jwt
from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from denta_api.database import get_db
from denta_api.models import User
from denta_api.security import decode_token, role_names_for
from denta_api.settings import Settings, get_settings


def bearer_token(authorization: Annotated[str | None, Header()] = None) -> str:
    if authorization is None or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="missing bearer token",
        )
    return authorization.removeprefix("Bearer ").strip()


def current_user(
    token: Annotated[str, Depends(bearer_token)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> User:
    try:
        claims = decode_token(token, settings, "access")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="invalid bearer token",
        ) from exc
    user_id = str(claims["sub"])
    user = db.scalar(
        select(User).options(selectinload(User.roles)).where(User.id == user_id, User.is_active)
    )
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="inactive user")
    if claims.get("tenant_id") != user.tenant_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="tenant mismatch")
    return user


def tenant_scoped_user(user: Annotated[User, Depends(current_user)]) -> User:
    if not user.tenant_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="tenant required")
    return user


def current_role_names(user: User) -> list[str]:
    return role_names_for(user)
