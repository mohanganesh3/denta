from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from denta_api import create_app
from denta_api.models import AgentMessage, AgentRun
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
    assert "Nora Singh RDH" in "".join(str(chunk) for chunk in chunks)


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
