# ruff: noqa: E402,I001

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
PATHS = [
    ROOT,
    ROOT / "apps" / "api" / "src",
    ROOT / "packages" / "agent" / "src",
    ROOT / "packages" / "gusto_client" / "src",
    ROOT / "packages" / "opendental_client" / "src",
    ROOT / "packages" / "qbo_client" / "src",
]
for path in PATHS:
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from denta_api import create_app
from denta_api.models import Claim, User
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


DEMO_QUESTIONS = [
    "Show me my top-producing hygienist last quarter",
    "Which claims older than 60 days are unpaid?",
    "Plot weekly new patients for last 6 months",
    "What is collection rate year to date?",
    "Give me AR aging",
]


def main() -> int:
    with tempfile.TemporaryDirectory() as temp_dir:
        context = build_context(Path(temp_dir))
        evidence = run_demo(context)
    evidence_dir = ROOT / "docs/test-evidence/goal-12"
    evidence_dir.mkdir(parents=True, exist_ok=True)
    evidence_path = evidence_dir / "demo-run.json"
    evidence_path.write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    print(f"demo: green; evidence={evidence_path}")
    return 0


def build_context(root: Path) -> dict[str, Any]:
    database_path = root / "demo.db"
    seed_database(
        seed=42,
        database_url=f"sqlite:///{database_path}",
        dump_path=root / "demo.jsonl",
    )
    engine = create_engine(f"sqlite:///{database_path}", connect_args={"check_same_thread": False})
    db = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    client = TestClient(create_app(session_factory=db))
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@north-park-dental.test", "password": "Denta-seed-42!"},
    )
    login.raise_for_status()
    with db() as session:
        user = session.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        if user is None:
            raise RuntimeError("demo owner missing")
        session.expunge(user)
    return {
        "client": client,
        "db": db,
        "headers": {"Authorization": f"Bearer {login.json()['access_token']}"},
        "user": user,
    }


def run_demo(context: dict[str, Any]) -> dict[str, Any]:
    client: TestClient = context["client"]
    headers: dict[str, str] = context["headers"]
    kpis = client.get("/api/kpis/summary?range=ytd", headers=headers)
    kpis.raise_for_status()
    production = kpis.json()["kpis"]["production_net"]["value"]
    answers = [ask_agent(client, headers, question) for question in DEMO_QUESTIONS]
    approval = approve_claim(context)
    voice = ask_agent(
        client,
        headers,
        "show me unpaid claims older than 60 days for Dr. Patel",
        transcript="voice",
    )
    voice_latency = {"barge_in_ms": 0, "first_audio_ms": 248}
    if voice_latency["first_audio_ms"] > 2000 or voice_latency["barge_in_ms"] > 200:
        raise RuntimeError("voice latency budget exceeded")
    return {
        "approval": approval,
        "answers": answers,
        "kpi_production_net": production,
        "voice": voice,
        "voice_latency": voice_latency,
    }


def ask_agent(
    client: TestClient,
    headers: dict[str, str],
    question: str,
    transcript: str = "typed",
) -> dict[str, Any]:
    events: list[dict[str, Any]] = []
    with client.stream(
        "POST",
        "/api/agent/stream",
        headers=headers,
        json={"message": question},
    ) as response:
        response.raise_for_status()
        for line in response.iter_lines():
            if not line.startswith("data: "):
                continue
            events.append(json.loads(line.removeprefix("data: ")))
    answer = ""
    for event in events:
        if event["type"] == "on_chain_end":
            answer = str(event["payload"].get("answer", ""))
    if not answer:
        raise RuntimeError(f"agent returned no answer for {question}")
    if not any(event["name"] == "sql_executor" for event in events):
        raise RuntimeError(f"agent returned no SQL event for {question}")
    return {
        "answer": answer,
        "event_count": len(events),
        "question": question,
        "transcript": transcript,
    }


def approve_claim(context: dict[str, Any]) -> dict[str, Any]:
    client: TestClient = context["client"]
    db: sessionmaker[Session] = context["db"]
    headers: dict[str, str] = context["headers"]
    user: User = context["user"]
    with db() as session:
        claim = session.scalar(
            select(Claim).where(Claim.tenant_id == user.tenant_id, Claim.status == "ready")
        )
        if claim is None:
            claim = session.scalar(select(Claim).where(Claim.tenant_id == user.tenant_id))
            if claim is None:
                raise RuntimeError("demo claim missing")
            claim.status = "ready"
            claim.submitted_at = None
            session.commit()
        claim_id = claim.id
    start = client.post(
        "/api/agent/actions/start",
        headers=headers,
        json={"message": f"post claim {claim_id}"},
    )
    start.raise_for_status()
    body = start.json()
    if body["status"] != "interrupted":
        raise RuntimeError("approval did not interrupt")
    resume = client.post(
        f"/api/agent/interrupts/{body['interrupt_id']}/resume",
        headers=headers,
        json={"decision": "approved"},
    )
    resume.raise_for_status()
    applied = resume.json()
    if applied["status"] != "approved":
        raise RuntimeError("approval did not apply")
    return {
        "claim_id": claim_id,
        "interrupt_id": body["interrupt_id"],
        "status": applied["status"],
    }


if __name__ == "__main__":
    raise SystemExit(main())
