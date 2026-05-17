from datetime import UTC, datetime, timedelta
from typing import Literal

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from denta_api.models import User
from denta_api.settings import Settings

TokenKind = Literal["access", "refresh"]

password_hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def role_names_for(user: User) -> list[str]:
    names = {role.name for role in user.roles}
    if user.role:
        names.add(user.role)
    return sorted(names)


def create_token(user: User, settings: Settings, kind: TokenKind) -> str:
    now = datetime.now(UTC)
    if kind == "access":
        expires_at = now + timedelta(minutes=settings.access_token_minutes)
    else:
        expires_at = now + timedelta(days=settings.refresh_token_days)
    claims: dict[str, object] = {
        "sub": user.id,
        "tenant_id": user.tenant_id,
        "roles": role_names_for(user),
        "typ": kind,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


def decode_token(token: str, settings: Settings, kind: TokenKind) -> dict[str, object]:
    claims = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    if claims.get("typ") != kind:
        raise jwt.InvalidTokenError("incorrect token kind")
    return claims
