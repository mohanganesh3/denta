from __future__ import annotations

from pathlib import Path

from denta_api import create_app
from denta_api.models import Base, Role, Tenant, User
from denta_api.security import hash_password
from denta_api.settings import Settings, get_settings
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker


def build_client(tmp_path: Path) -> TestClient:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'goal12.db'}",
        connect_args={"check_same_thread": False},
    )
    session_factory: sessionmaker[Session] = sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
    )
    Base.metadata.create_all(engine)
    settings = Settings(
        database_url=str(engine.url),
        jwt_secret="goal-twelve-secret-goal-twelve-secret",
    )
    app = create_app(session_factory=session_factory)
    app.dependency_overrides[get_settings] = lambda: settings
    password = "NorthPark-verified-42"
    with session_factory() as db:
        tenant = Tenant(slug="north-park", name="North Park Dental")
        role = Role(name="owner")
        db.add_all([tenant, role])
        db.flush()
        user = User(
            tenant_id=tenant.id,
            email="owner@northpark.test",
            password_hash_argon2id=hash_password(password),
            full_name="Sara Chen",
            role="owner",
            roles=[role],
        )
        db.add(user)
        db.commit()
    client = TestClient(app)
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@northpark.test", "password": password},
    )
    assert login.status_code == 200
    client.headers.update({"Authorization": f"Bearer {login.json()['access_token']}"})
    return client


def test_preview_routes_return_honest_agent_output(tmp_path: Path) -> None:
    client = build_client(tmp_path)

    for feature in ["inventory", "inbound_voice", "payroll"]:
        response = client.get(f"/api/preview/{feature}")
        assert response.status_code == 200
        body = response.json()
        assert body["feature"] == feature
        assert body["tool_trace"] == ["preview_explain", "preview_draft_workflow"]
        assert "I don't have" in body["honest_dialog"]
        assert "here's what I CAN do" in body["honest_dialog"]
        assert body["source_status"]
        assert body["workflow_steps"]


def test_unknown_preview_feature_is_rejected(tmp_path: Path) -> None:
    client = build_client(tmp_path)

    response = client.get("/api/preview/unknown")

    assert response.status_code == 404
