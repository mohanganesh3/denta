from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import jwt
from denta_api import create_app
from denta_api.models import Base, Claim, Patient, Role, Tenant, User
from denta_api.security import create_token, hash_password
from denta_api.settings import Settings, get_settings
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker


@dataclass
class ApiContext:
    client: TestClient
    session_factory: sessionmaker[Session]
    tenant_id: str
    other_tenant_id: str
    claim_id: str
    other_claim_id: str
    biller_email: str
    hygienist_email: str
    password: str


def build_context(tmp_path: Path) -> ApiContext:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'goal2.db'}",
        connect_args={"check_same_thread": False},
    )
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(engine)
    settings = Settings(
        database_url=str(engine.url),
        jwt_secret="goal-two-secret-goal-two-secret-1",
    )
    app = create_app(session_factory=session_factory)
    app.dependency_overrides[get_settings] = lambda: settings
    password = "NorthPark-verified-42"
    with session_factory() as db:
        tenant = Tenant(slug="north-park", name="North Park Dental")
        other_tenant = Tenant(slug="ridge", name="Ridge Dental")
        db.add_all([tenant, other_tenant])
        db.flush()
        roles = {
            name: Role(name=name)
            for name in ("owner", "biller", "hygienist", "dentist", "office_manager")
        }
        db.add_all(roles.values())
        db.flush()
        patient = Patient(
            tenant_id=tenant.id,
            first_name="Asha",
            last_name="Raman",
            dob=date(1987, 4, 12),
            sex="female",
        )
        other_patient = Patient(
            tenant_id=other_tenant.id,
            first_name="Luis",
            last_name="Mehta",
            dob=date(1979, 8, 4),
            sex="male",
        )
        db.add_all([patient, other_patient])
        db.flush()
        biller = User(
            tenant_id=tenant.id,
            email="biller@northpark.test",
            password_hash_argon2id=hash_password(password),
            full_name="Nina Rao",
            role="biller",
            roles=[roles["biller"]],
        )
        hygienist = User(
            tenant_id=tenant.id,
            email="hygienist@northpark.test",
            password_hash_argon2id=hash_password(password),
            full_name="Mara Chen",
            role="hygienist",
            roles=[roles["hygienist"]],
        )
        claim = Claim(
            tenant_id=tenant.id,
            patient_id=patient.id,
            status="ready",
            total_billed_cents=18400,
            total_paid_cents=0,
        )
        other_claim = Claim(
            tenant_id=other_tenant.id,
            patient_id=other_patient.id,
            status="ready",
            total_billed_cents=9900,
            total_paid_cents=0,
        )
        db.add_all([biller, hygienist, claim, other_claim])
        db.commit()
        return ApiContext(
            client=TestClient(app),
            session_factory=session_factory,
            tenant_id=tenant.id,
            other_tenant_id=other_tenant.id,
            claim_id=claim.id,
            other_claim_id=other_claim.id,
            biller_email=biller.email,
            hygienist_email=hygienist.email,
            password=password,
        )


def access_for(context: ApiContext, email: str) -> str:
    response = context.client.post(
        "/api/auth/login",
        json={"email": email, "password": context.password},
    )
    assert response.status_code == 200
    return str(response.json()["access_token"])


def test_health_route_remains_available(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    assert context.client.get("/health").json() == {"status": "ok"}


def test_login_returns_bearer_access_token(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post(
        "/api/auth/login",
        json={"email": context.biller_email, "password": context.password},
    )
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    assert len(response.json()["access_token"]) > 32


def test_login_sets_http_only_refresh_cookie(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post(
        "/api/auth/login",
        json={"email": context.biller_email, "password": context.password},
    )
    cookie = response.headers["set-cookie"].lower()
    assert "refresh_token=" in cookie
    assert "httponly" in cookie
    assert "samesite=strict" in cookie


def test_login_rejects_wrong_password(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post(
        "/api/auth/login",
        json={"email": context.biller_email, "password": "not-the-password"},
    )
    assert response.status_code == 401


def test_login_accepts_trimmed_case_variant_email(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post(
        "/api/auth/login",
        json={"email": f"  {context.biller_email.upper()}  ", "password": context.password},
    )
    assert response.status_code == 200


def test_me_returns_tenant_and_roles(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    token = access_for(context, context.biller_email)
    response = context.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    body = response.json()
    assert body["tenant_id"] == context.tenant_id
    assert body["roles"] == ["biller"]


def test_me_rejects_missing_bearer_token(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.get("/api/auth/me")
    assert response.status_code == 401


def test_me_rejects_refresh_token_as_access_token(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    settings = Settings(database_url="sqlite://", jwt_secret="goal-two-secret-goal-two-secret-1")
    with context.session_factory() as db:
        user = db.scalar(select(User).where(User.email == context.biller_email))
        assert user is not None
        token = create_token(user, settings, "refresh")
    response = context.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_me_rejects_token_with_cross_tenant_claim(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    settings = Settings(
        database_url="sqlite://",
        jwt_secret="goal-two-secret-goal-two-secret-1",
    )
    with context.session_factory() as db:
        user = db.scalar(select(User).where(User.email == context.biller_email))
        assert user is not None
        now = datetime.now(UTC)
        token = jwt.encode(
            {
                "sub": user.id,
                "tenant_id": context.other_tenant_id,
                "roles": ["biller"],
                "typ": "access",
                "iat": int(now.timestamp()),
                "exp": int((now + timedelta(minutes=15)).timestamp()),
            },
            settings.jwt_secret,
            algorithm="HS256",
        )
    response = context.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_refresh_cookie_issues_new_access_token(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    login_response = context.client.post(
        "/api/auth/login",
        json={"email": context.biller_email, "password": context.password},
    )
    refresh_token = login_response.cookies["refresh_token"]
    context.client.cookies.set("refresh_token", refresh_token)
    response = context.client.post("/api/auth/refresh")
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"


def test_logout_clears_refresh_cookie(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post("/api/auth/logout")
    assert response.status_code == 200
    assert "refresh_token=" in response.headers["set-cookie"].lower()


def test_hygienist_cannot_post_claim(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    token = access_for(context, context.hygienist_email)
    response = context.client.post(
        f"/api/claims/{context.claim_id}/post",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 403


def test_biller_direct_claim_post_requires_interrupt(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    token = access_for(context, context.biller_email)
    response = context.client.post(
        f"/api/claims/{context.claim_id}/post",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 409
    with context.session_factory() as db:
        claim = db.get(Claim, context.claim_id)
        assert claim is not None
        assert claim.status == "ready"


def test_tenant_scope_blocks_other_tenant_claim(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    token = access_for(context, context.biller_email)
    response = context.client.post(
        f"/api/claims/{context.other_claim_id}/post",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 404


def test_casbin_policy_uses_exact_action_matching(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    token = access_for(context, context.biller_email)
    response = context.client.post(
        f"/api/claims/{context.claim_id}/post-anything",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 404
