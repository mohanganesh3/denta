from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from denta_api import create_app
from denta_api.models import AgentInterrupt, AgentRun
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


@dataclass
class ReportingContext:
    client: TestClient
    session_factory: sessionmaker[Session]
    token: str


def build_context(tmp_path: Path) -> ReportingContext:
    database_path = tmp_path / "goal10.db"
    database_url = f"sqlite:///{database_path}"
    seed_database(seed=42, database_url=database_url, dump_path=tmp_path / "goal10.jsonl")
    engine = create_engine(database_url, connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    client = TestClient(create_app(session_factory=session_factory))
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@north-park-dental.test", "password": "Denta-seed-42!"},
    )
    assert login.status_code == 200
    return ReportingContext(
        client=client,
        session_factory=session_factory,
        token=str(login.json()["access_token"]),
    )


def auth_header(context: ReportingContext) -> dict[str, str]:
    return {"Authorization": f"Bearer {context.token}"}


def test_reporting_agent_builds_month_close_interrupt(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post(
        "/api/reports/month-close/propose",
        headers=auth_header(context),
        json={"month": "2026-05"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "interrupted"
    assert body["approval"]["action"] == "qbo_journalentry_create"
    assert body["approval"]["tool_trace"] == [
        "daysheet_generate",
        "month_close_build",
        "qbo_journalentry_create",
    ]
    assert body["approval"]["after"]["entry_count"] >= 10
    assert body["approval"]["after"]["total_debits_cents"] == body["approval"]["after"][
        "total_credits_cents"
    ]
    with context.session_factory() as db:
        run = db.get(AgentRun, body["run_id"])
        pending = db.get(AgentInterrupt, body["interrupt_id"])
    assert run is not None
    assert run.status == "interrupted"
    assert pending is not None
    assert pending.status == "pending"


def test_reports_summary_is_source_backed_and_balanced(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.get(
        "/api/reports/summary?month=2026-05",
        headers=auth_header(context),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["daysheet"]["source_query"] == (
        "ledger_entries grouped by type, posted_at, and tenant_id"
    )
    assert body["daysheet"]["production_cents"] > 0
    assert body["month_close"]["entry_count"] >= 10
    assert body["month_close"]["balanced"] is True
    assert body["month_close"]["qbo_status"] == "credentials required"
    assert body["pnl"]["collections_cents"] > 0
    assert body["pnl"]["overhead_pct"] >= 0
    assert body["ar_aging"]
    assert body["provider_compensation"]
    assert {run["type"] for run in body["recent_runs"]} == {
        "AR aging",
        "Daysheet",
        "Month close",
        "P&L",
    }


def test_reporting_resume_requires_qbo_credentials(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    start = context.client.post(
        "/api/reports/month-close/propose",
        headers=auth_header(context),
        json={"month": "2026-05"},
    )
    assert start.status_code == 200
    interrupt_id = start.json()["interrupt_id"]
    response = context.client.post(
        f"/api/agent/interrupts/{interrupt_id}/resume",
        headers=auth_header(context),
        json={"decision": "approved"},
    )
    assert response.status_code == 409
    assert response.json()["detail"] == (
        "QuickBooks sandbox credentials are required before posting journal entries."
    )
    with context.session_factory() as db:
        pending = db.get(AgentInterrupt, interrupt_id)
        qbo_rows = db.execute(select(AgentInterrupt).where(AgentInterrupt.id == interrupt_id)).all()
    assert pending is not None
    assert pending.status == "pending"
    assert qbo_rows


def test_month_close_pdf_opens(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.get(
        "/api/reports/month-close/pdf?month=2026-05",
        headers=auth_header(context),
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")
