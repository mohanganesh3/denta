from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from denta_api import create_app
from denta_api.models import AgentInterrupt, AgentMessage, AgentRun, AuditLog, Claim, User
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


@dataclass
class AgentContext:
    client: TestClient
    session_factory: sessionmaker[Session]
    token: str


def build_context(tmp_path: Path) -> AgentContext:
    database_path = tmp_path / "goal7.db"
    database_url = f"sqlite:///{database_path}"
    seed_database(seed=42, database_url=database_url, dump_path=tmp_path / "goal7.jsonl")
    engine = create_engine(database_url, connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    client = TestClient(create_app(session_factory=session_factory))
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@north-park-dental.test", "password": "Denta-seed-42!"},
    )
    assert login.status_code == 200
    return AgentContext(
        client=client,
        session_factory=session_factory,
        token=str(login.json()["access_token"]),
    )


def auth_header(context: AgentContext) -> dict[str, str]:
    return {"Authorization": f"Bearer {context.token}"}


def auth_for(context: AgentContext, email: str) -> dict[str, str]:
    response = context.client.post(
        "/api/auth/login",
        json={"email": email, "password": "Denta-seed-42!"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def ready_claim_id(context: AgentContext) -> str:
    with context.session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        claim = db.scalar(select(Claim).where(Claim.tenant_id == user.tenant_id))
        assert claim is not None
        claim.status = "ready"
        claim.submitted_at = None
        db.commit()
        return claim.id


def ready_claim_ids(context: AgentContext, count: int = 3) -> list[str]:
    with context.session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        claims = (
            db.scalars(select(Claim).where(Claim.tenant_id == user.tenant_id).limit(count))
            .unique()
            .all()
        )
        assert len(claims) == count
        for claim in claims:
            claim.status = "ready"
            claim.submitted_at = None
        db.commit()
        return [claim.id for claim in claims]


def parse_sse(body: str) -> list[dict[str, object]]:
    events = []
    for line in body.splitlines():
        if line.startswith("data: "):
            events.append(json.loads(line.removeprefix("data: ")))
    return events


def test_agent_stream_emits_tool_and_token_events(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post(
        "/api/agent/stream",
        headers=auth_header(context),
        json={"message": "Show me my top-producing hygienist last quarter"},
    )
    assert response.status_code == 200
    events = parse_sse(response.text)
    assert any(event["type"] == "on_tool_start" for event in events)
    assert any(
        event["type"] == "on_tool_end" and event["name"] == "sql_executor" for event in events
    )
    chunks = [
        event["payload"]["content"] for event in events if event["type"] == "on_chat_model_stream"
    ]
    assert len(chunks) > 1
    answer = "".join(str(chunk) for chunk in chunks)
    assert "top-producing hygienist" in answer
    assert "RDH" in answer


def test_agent_persists_thread_run_and_messages(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    response = context.client.post(
        "/api/agent/stream",
        headers=auth_header(context),
        json={"message": "Which claims older than 60 days are unpaid?"},
    )
    assert response.status_code == 200
    with context.session_factory() as db:
        runs = db.scalars(select(AgentRun).where(AgentRun.status == "completed")).all()
        messages = db.scalars(select(AgentMessage).where(AgentMessage.role == "assistant")).all()
    assert runs
    assert any("unpaid claims older than 60 days" in message.content for message in messages)
    assert any(message.citations for message in messages)


def test_action_start_pauses_with_interrupt_row(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    claim_id = ready_claim_id(context)
    response = context.client.post(
        "/api/agent/actions/start",
        headers=auth_header(context),
        json={"message": f"post claim {claim_id}"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "interrupted"
    assert body["approval"]["before"]["status"] == "ready"
    assert body["approval"]["after"]["status"] == "submitted"
    with context.session_factory() as db:
        claim = db.get(Claim, claim_id)
        run = db.get(AgentRun, body["run_id"])
        pending = db.get(AgentInterrupt, body["interrupt_id"])
        audits = db.scalars(select(AuditLog).where(AuditLog.resource_id == claim_id)).all()
    assert claim is not None
    assert claim.status == "ready"
    assert run is not None
    assert run.status == "interrupted"
    assert pending is not None
    assert pending.status == "pending"
    assert audits == []


def test_approved_resume_mutates_and_writes_audit_row(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    claim_id = ready_claim_id(context)
    start = context.client.post(
        "/api/agent/actions/start",
        headers=auth_header(context),
        json={"message": f"post claim {claim_id}"},
    )
    assert start.status_code == 200
    interrupt_id = start.json()["interrupt_id"]
    response = context.client.post(
        f"/api/agent/interrupts/{interrupt_id}/resume",
        headers=auth_header(context),
        json={"decision": "approved"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "approved"
    with context.session_factory() as db:
        claim = db.get(Claim, claim_id)
        interrupt = db.get(AgentInterrupt, interrupt_id)
        audits = db.scalars(select(AuditLog).where(AuditLog.resource_id == claim_id)).all()
    assert claim is not None
    assert claim.status == "submitted"
    assert claim.submitted_at is not None
    assert interrupt is not None
    assert interrupt.status == "approved"
    assert len(audits) == 1
    assert audits[0].before is not None
    assert audits[0].before["status"] == "ready"
    assert audits[0].after is not None
    assert audits[0].after["status"] == "submitted"


def test_claim_batch_post_pauses_then_submits_three_claims(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    claim_ids = ready_claim_ids(context)
    start = context.client.post(
        "/api/claims/batch/propose",
        headers=auth_header(context),
        json={"action": "post", "claim_ids": claim_ids},
    )
    assert start.status_code == 200
    body = start.json()
    assert body["status"] == "interrupted"
    assert body["approval"]["action"] == "claim_batch_post"
    assert body["approval"]["idempotency_key"] == f"claims:post:{','.join(claim_ids)}"
    assert body["approval"]["tool_trace"] == ["claim_list", "claim_batch_action"]
    assert len(body["approval"]["before"]["claims"]) == 3
    with context.session_factory() as db:
        claims = db.scalars(select(Claim).where(Claim.id.in_(claim_ids))).all()
        pending = db.get(AgentInterrupt, body["interrupt_id"])
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "claim_batch_post")
        ).all()
    assert {claim.status for claim in claims} == {"ready"}
    assert pending is not None
    assert pending.status == "pending"
    assert audits == []

    response = context.client.post(
        f"/api/agent/interrupts/{body['interrupt_id']}/resume",
        headers=auth_header(context),
        json={"decision": "approved"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "approved"
    with context.session_factory() as db:
        claims = db.scalars(select(Claim).where(Claim.id.in_(claim_ids))).all()
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "claim_batch_post")
        ).all()
    assert {claim.status for claim in claims} == {"submitted"}
    assert all(claim.submitted_at is not None for claim in claims)
    assert len(audits) == 1
    assert audits[0].after is not None
    assert len(audits[0].after["claims"]) == 3
    assert audits[0].after["status"] == "submitted"
    assert audits[0].external_request_id == f"claims:post:{','.join(claim_ids)}"


def test_rejected_resume_leaves_claim_unchanged(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    claim_id = ready_claim_id(context)
    start = context.client.post(
        "/api/agent/actions/start",
        headers=auth_header(context),
        json={"message": f"post claim {claim_id}"},
    )
    assert start.status_code == 200
    interrupt_id = start.json()["interrupt_id"]
    response = context.client.post(
        f"/api/agent/interrupts/{interrupt_id}/resume",
        headers=auth_header(context),
        json={"decision": "rejected"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "rejected"
    with context.session_factory() as db:
        claim = db.get(Claim, claim_id)
        interrupt = db.get(AgentInterrupt, interrupt_id)
        audits = db.scalars(select(AuditLog).where(AuditLog.resource_id == claim_id)).all()
    assert claim is not None
    assert claim.status == "ready"
    assert claim.submitted_at is None
    assert interrupt is not None
    assert interrupt.status == "rejected"
    assert audits == []


def test_hygienist_cannot_resume_claim_approval(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    claim_id = ready_claim_id(context)
    start = context.client.post(
        "/api/agent/actions/start",
        headers=auth_header(context),
        json={"message": f"post claim {claim_id}"},
    )
    assert start.status_code == 200
    interrupt_id = start.json()["interrupt_id"]
    response = context.client.post(
        f"/api/agent/interrupts/{interrupt_id}/resume",
        headers=auth_for(context, "hygienist@north-park-dental.test"),
        json={"decision": "approved"},
    )
    assert response.status_code == 403
    with context.session_factory() as db:
        claim = db.get(Claim, claim_id)
        interrupt = db.get(AgentInterrupt, interrupt_id)
        audits = db.scalars(select(AuditLog).where(AuditLog.resource_id == claim_id)).all()
    assert claim is not None
    assert claim.status == "ready"
    assert interrupt is not None
    assert interrupt.status == "pending"
    assert audits == []
