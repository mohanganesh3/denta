from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import httpx
from denta_api import create_app
from denta_api.models import Base, Role, Tenant, User
from denta_api.security import hash_password
from denta_api.settings import Settings, get_settings
from fastapi.testclient import TestClient
from opendental_client import OpenDentalClient, OpenDentalCredentials
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker


class SurfaceTransport(httpx.AsyncBaseTransport):
    def __init__(self) -> None:
        self.calls: list[str] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request.url.path)
        payloads: dict[str, object] = {
            "/api/v1/appointments": [
                {
                    "AptNum": 8801,
                    "PatNum": 2841,
                    "ProvNum": 7,
                    "Op": 2,
                    "AptStatus": "Scheduled",
                    "AptDateTime": "2026-05-19T14:15:00",
                    "Pattern": "XXXXXXXXXXXX",
                }
            ],
            "/api/v1/procedurelogs": [
                {
                    "ProcNum": 101,
                    "PatNum": 2841,
                    "AptNum": 8801,
                    "ProcDate": "2026-05-19",
                    "ProcFee": 340.0,
                    "ProcStatus": "C",
                    "ProvNum": 7,
                },
                {
                    "ProcNum": 102,
                    "PatNum": 2899,
                    "ProcDate": "2026-05-18",
                    "ProcFee": 860.0,
                    "ProcStatus": "C",
                    "ProvNum": 3,
                },
            ],
            "/api/v1/payments": [
                {"PayNum": 301, "PatNum": 2841, "PayDate": "2026-05-19", "PayAmt": 520.0}
            ],
            "/api/v1/recalls": [
                {"RecallNum": 77, "PatNum": 2841, "DateDue": "2026-05-01"},
                {"RecallNum": 78, "PatNum": 2899, "DateDue": "2026-06-03"},
            ],
        }
        payload = payloads.get(request.url.path)
        if payload is None:
            return httpx.Response(status_code=404, request=request)
        return httpx.Response(
            status_code=200,
            content=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
            request=request,
        )


@dataclass
class SurfaceContext:
    client: TestClient
    transport: SurfaceTransport
    token: str


def build_context(tmp_path: Path) -> SurfaceContext:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'goal7.db'}",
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
        jwt_secret="goal-seven-secret-goal-seven-secret",
        opendental_developer_key="dev-key",
        opendental_customer_key="customer-key",
        opendental_min_interval_seconds=0,
    )
    app = create_app(session_factory=session_factory)
    app.dependency_overrides[get_settings] = lambda: settings
    transport = SurfaceTransport()

    def client_factory() -> OpenDentalClient:
        return OpenDentalClient(
            base_url="https://unit.test/api/v1",
            credentials=OpenDentalCredentials(developer_key="dev-key", customer_key="customer-key"),
            client=httpx.AsyncClient(transport=transport),
            min_interval_seconds=0,
        )

    app.state.opendental_client_factory = client_factory
    password = "NorthPark-verified-42"
    with session_factory() as db:
        tenant = Tenant(slug="north-park", name="North Park Dental")
        role = Role(name="owner")
        db.add_all([tenant, role])
        db.flush()
        db.add(
            User(
                tenant_id=tenant.id,
                email="owner@northpark.test",
                password_hash_argon2id=hash_password(password),
                full_name="Sara Chen",
                role="owner",
                roles=[role],
            )
        )
        db.commit()

    client = TestClient(app)
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@northpark.test", "password": password},
    )
    assert login.status_code == 200
    return SurfaceContext(client=client, transport=transport, token=str(login.json()["access_token"]))


def test_huddle_surface_uses_open_dental_sources(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.get(
        "/api/surfaces/huddle",
        params={"date": "2026-05-19"},
        headers={"Authorization": f"Bearer {context.token}"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["source_system"] == "opendental"
    assert body["production"]["value_cents"] == 120000
    assert body["collections"]["value_cents"] == 52000
    assert body["today"][0]["source_ref"] == "appointments:8801"
    assert body["recall_candidates"][0]["source_ref"] == "recalls:77"
    assert "/api/v1/appointments" in context.transport.calls
    assert "/api/v1/procedurelogs" in context.transport.calls
    assert "/api/v1/payments" in context.transport.calls
    assert "/api/v1/recalls" in context.transport.calls
