from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from denta_api import create_app
from denta_api.models import Appointment, User
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


@dataclass
class SchedulingContext:
    client: TestClient
    session_factory: sessionmaker[Session]
    token: str


def build_context(tmp_path: Path) -> SchedulingContext:
    database_path = tmp_path / "goal9.db"
    database_url = f"sqlite:///{database_path}"
    seed_database(seed=42, database_url=database_url, dump_path=tmp_path / "goal9.jsonl")
    engine = create_engine(database_url, connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    client = TestClient(create_app(session_factory=session_factory))
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@north-park-dental.test", "password": "Denta-seed-42!"},
    )
    assert login.status_code == 200
    return SchedulingContext(
        client=client,
        session_factory=session_factory,
        token=str(login.json()["access_token"]),
    )


def auth_header(context: SchedulingContext) -> dict[str, str]:
    return {"Authorization": f"Bearer {context.token}"}


def appointment_count(context: SchedulingContext) -> int:
    with context.session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        stmt = select(func.count(Appointment.id)).where(Appointment.tenant_id == user.tenant_id)
        return int(
            db.scalar(stmt) or 0
        )


def test_scheduling_agent_interrupts_and_books_idempotently(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    before_count = appointment_count(context)
    start = context.client.post(
        "/api/scheduling/propose",
        headers=auth_header(context),
        json={"target_date": "2026-05-19"},
    )
    assert start.status_code == 200
    body = start.json()
    assert body["status"] == "interrupted"
    assert body["approval"]["action"] == "appointment_book"
    assert body["approval"]["tool_trace"] == [
        "od_appointment_slots_find",
        "od_recall_score_batch",
        "od_appointment_create",
    ]
    resume = context.client.post(
        f"/api/agent/interrupts/{body['interrupt_id']}/resume",
        headers=auth_header(context),
        json={"decision": "approved"},
    )
    assert resume.status_code == 200
    assert resume.json()["status"] == "approved"
    assert appointment_count(context) == before_count + 1

    second = context.client.post(
        "/api/scheduling/propose",
        headers=auth_header(context),
        json={"target_date": "2026-05-19"},
    )
    assert second.status_code == 200
    second_resume = context.client.post(
        f"/api/agent/interrupts/{second.json()['interrupt_id']}/resume",
        headers=auth_header(context),
        json={"decision": "approved"},
    )
    assert second_resume.status_code == 200
    assert appointment_count(context) == before_count + 1


def test_recall_workbench_scores_real_rows(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.get(
        "/api/workbench/recall?horizon=due",
        headers=auth_header(context),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["recalls"]
    first = body["recalls"][0]
    assert first["score"] >= body["recalls"][-1]["score"]
    assert first["patient_id"]
    assert first["factors"]
    assert "recall targets joined to patients" in body["source_query"]
