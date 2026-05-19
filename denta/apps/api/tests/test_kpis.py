from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from denta_api import create_app
from denta_api.models import Provider
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


@dataclass
class KpiContext:
    client: TestClient
    session_factory: sessionmaker[Session]
    token: str


def build_context(tmp_path: Path) -> KpiContext:
    database_path = tmp_path / "goal4.db"
    database_url = f"sqlite:///{database_path}"
    seed_database(seed=42, database_url=database_url, dump_path=tmp_path / "goal4.jsonl")
    engine = create_engine(database_url, connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    client = TestClient(create_app(session_factory=session_factory))
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@north-park-dental.test", "password": "Denta-seed-42!"},
    )
    assert login.status_code == 200
    return KpiContext(
        client=client,
        session_factory=session_factory,
        token=str(login.json()["access_token"]),
    )


def auth_header(context: KpiContext) -> dict[str, str]:
    return {"Authorization": f"Bearer {context.token}"}


def test_summary_returns_every_goal_4_kpi(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.get("/api/kpis/summary?range=ytd", headers=auth_header(context))
    assert response.status_code == 200
    body = response.json()
    expected = {
        "production_net",
        "collection_rate",
        "overhead_percent",
        "case_acceptance",
        "new_patients",
        "production_per_hour_provider",
        "production_per_visit_provider",
        "hygiene_reappointment_rate",
        "schedule_utilization",
        "no_show_same_day_cancel_rate",
        "doctor_hygiene_split",
        "ar_aging",
        "open_claims_aging",
        "active_patient_count",
    }
    assert set(body["kpis"]) == expected
    for payload in body["kpis"].values():
        assert payload["target"]
        assert payload["last_updated"]
        assert payload["source_query"]


def test_ytd_kpis_match_seed_42_golden_values(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.get("/api/kpis/summary?range=ytd", headers=auth_header(context))
    kpis = response.json()["kpis"]

    assert kpis["production_net"]["value"] == 100_682_645
    assert kpis["collection_rate"]["value"] == 0.99
    assert kpis["overhead_percent"]["value"] == 0.62
    assert kpis["case_acceptance"]["value"] == 0.7684
    assert kpis["new_patients"]["value"] == 313
    assert kpis["production_per_hour_provider"]["value"] == 54_210.19
    assert kpis["production_per_visit_provider"]["value"] == 54_938.16
    assert kpis["hygiene_reappointment_rate"]["value"] == 0.8344
    assert kpis["schedule_utilization"]["value"] == 0.4164
    assert kpis["no_show_same_day_cancel_rate"]["value"] == 0.0607
    assert kpis["doctor_hygiene_split"]["value"] == {"doctor": 0.8645, "hygiene": 0.1355}
    assert kpis["ar_aging"]["value"] == {
        "0-30": 0.5511,
        "31-60": 0.2202,
        "61-90": 0.1188,
        "90+": 0.1098,
    }
    assert kpis["open_claims_aging"]["value"] == {
        "0-30": 7_601_000,
        "31-60": 3_037_000,
        "61-90": 1_639_000,
        "90+": 1_515_000,
    }
    assert kpis["active_patient_count"]["value"] == 1116


def test_single_metric_supports_provider_filter(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    with context.session_factory() as db:
        provider = db.scalar(select(Provider).where(Provider.full_name == "Dr. Maya Patel"))
        assert provider is not None
    response = context.client.get(
        f"/api/kpis/production_net?range=ytd&provider_id={provider.id}",
        headers=auth_header(context),
    )
    assert response.status_code == 200
    assert response.json()["value"] > 0


def test_kpis_require_auth_and_known_metric(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    missing_auth = context.client.get("/api/kpis/summary?range=ytd")
    unknown = context.client.get("/api/kpis/not_a_metric?range=ytd", headers=auth_header(context))
    assert missing_auth.status_code == 401
    assert unknown.status_code == 404
