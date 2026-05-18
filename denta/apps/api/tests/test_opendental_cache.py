from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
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


class AppointmentTransport(httpx.AsyncBaseTransport):
    def __init__(self, pages: list[list[dict[str, object]]]) -> None:
        self.pages = pages
        self.appointment_calls = 0

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        if request.method == "GET" and request.url.path.endswith("/appointments"):
            index = min(self.appointment_calls, len(self.pages) - 1)
            self.appointment_calls += 1
            return httpx.Response(
                status_code=200,
                content=json.dumps(self.pages[index]).encode(),
                headers={"Content-Type": "application/json"},
                request=request,
            )
        return httpx.Response(status_code=404, request=request)


@dataclass
class CacheContext:
    client: TestClient
    transport: AppointmentTransport
    tenant_id: str
    token: str


def build_context(tmp_path: Path, pages: list[list[dict[str, object]]]) -> CacheContext:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'goal4.db'}",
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
        jwt_secret="goal-four-secret-goal-four-secret",
        opendental_developer_key="dev-key",
        opendental_customer_key="customer-key",
        opendental_min_interval_seconds=0,
    )
    app = create_app(session_factory=session_factory)
    app.dependency_overrides[get_settings] = lambda: settings
    transport = AppointmentTransport(pages)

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
        tenant_id = tenant.id

    client = TestClient(app)
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@northpark.test", "password": password},
    )
    assert login.status_code == 200
    return CacheContext(
        client=client,
        transport=transport,
        tenant_id=tenant_id,
        token=str(login.json()["access_token"]),
    )


def auth_headers(context: CacheContext) -> dict[str, str]:
    return {"Authorization": f"Bearer {context.token}"}


def appointment_page(status: str) -> list[dict[str, object]]:
    return [
        {
            "AptNum": 8801,
            "PatNum": 2841,
            "ProvNum": 7,
            "Op": 2,
            "AptStatus": status,
            "AptDateTime": "2026-05-19T14:15:00",
            "Pattern": "XXXXXXXXXXXX",
            "Note": "Huddle View fill candidate",
        }
    ]


def test_appointment_api_returns_identical_json_from_warm_cache(tmp_path: Path) -> None:
    context = build_context(tmp_path, [appointment_page("Scheduled")])
    path = f"/api/practices/{context.tenant_id}/appointments"
    first = context.client.get(
        path,
        params={"date": date(2026, 5, 19).isoformat()},
        headers=auth_headers(context),
    )
    second = context.client.get(
        path,
        params={"date": date(2026, 5, 19).isoformat()},
        headers=auth_headers(context),
    )

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json() == second.json()
    assert context.transport.appointment_calls == 1
    assert first.json()["appointments"][0]["AptNum"] == 8801


def test_webhook_invalidation_forces_next_open_dental_refresh(tmp_path: Path) -> None:
    context = build_context(
        tmp_path,
        [appointment_page("Scheduled"), appointment_page("Complete")],
    )
    path = f"/api/practices/{context.tenant_id}/appointments"
    first = context.client.get(
        path,
        params={"date": "2026-05-19"},
        headers=auth_headers(context),
    )
    assert first.status_code == 200

    webhook = context.client.post(
        f"/api/practices/{context.tenant_id}/opendental/webhook",
        json={"watch_table": "Appointment", "payload": {"AptNum": 8801}},
        headers=auth_headers(context),
    )
    assert webhook.status_code == 200

    refreshed = context.client.get(
        path,
        params={"date": "2026-05-19"},
        headers=auth_headers(context),
    )

    assert refreshed.status_code == 200
    assert refreshed.json()["appointments"][0]["AptStatus"] == "Complete"
    assert context.transport.appointment_calls == 2


def test_practice_route_rejects_cross_tenant_identifier(tmp_path: Path) -> None:
    context = build_context(tmp_path, [appointment_page("Scheduled")])
    response = context.client.get(
        "/api/practices/not-this-practice/appointments",
        params={"date": "2026-05-19"},
        headers=auth_headers(context),
    )
    assert response.status_code == 404
    assert context.transport.appointment_calls == 0
