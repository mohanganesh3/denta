from datetime import UTC, datetime
from typing import Annotated

import jwt
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from denta_api.database import get_db
from denta_api.deps import current_user
from denta_api.models import User
from denta_api.schemas import LoginRequest, MeResponse, MessageResponse, TokenResponse
from denta_api.security import create_token, decode_token, role_names_for, verify_password
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


def user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(
        select(User)
        .options(selectinload(User.roles))
        .where(User.email == email.lower().strip(), User.is_active)
    )


@router.post("/login", response_model=TokenResponse)
def login(
    request: LoginRequest,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TokenResponse:
    user = user_by_email(db, request.email)
    if user is None or not verify_password(request.password, user.password_hash_argon2id):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="invalid credentials",
        )
    user.last_login_at = datetime.now(UTC)
    db.add(user)
    db.commit()
    access_token = create_token(user, settings, "access")
    refresh_token = create_token(user, settings, "refresh")
    response.set_cookie(
        "refresh_token",
        refresh_token,
        httponly=True,
        secure=True,
        samesite="strict",
        max_age=settings.refresh_token_days * 24 * 60 * 60,
    )
    return TokenResponse(access_token=access_token)


@router.post("/refresh", response_model=TokenResponse)
def refresh(
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    refresh_token: Annotated[str | None, Cookie()] = None,
) -> TokenResponse:
    if refresh_token is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="missing refresh token",
        )
    try:
        claims = decode_token(refresh_token, settings, "refresh")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="invalid refresh token",
        ) from exc
    user = db.scalar(
        select(User)
        .options(selectinload(User.roles))
        .where(User.id == str(claims["sub"]), User.is_active)
    )
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="inactive user")
    return TokenResponse(access_token=create_token(user, settings, "access"))


@router.post("/logout", response_model=MessageResponse)
def logout(response: Response) -> MessageResponse:
    response.delete_cookie("refresh_token")
    return MessageResponse(detail="logged out")


@router.get("/me", response_model=MeResponse)
def me(user: Annotated[User, Depends(current_user)]) -> MeResponse:
    return MeResponse(
        id=user.id,
        tenant_id=user.tenant_id,
        email=user.email,
        full_name=user.full_name,
        roles=role_names_for(user),
    )
