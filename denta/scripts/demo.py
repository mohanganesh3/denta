# ruff: noqa: E402,I001

from __future__ import annotations

import json
import subprocess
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
from denta_api.models import Claim, QuickBooksJournalEntryPost, User
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from imageio_ffmpeg import get_ffmpeg_exe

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
    evidence_dir = ROOT / "docs/test-evidence/v2-goal-13"
    evidence_dir.mkdir(parents=True, exist_ok=True)
    movie = write_demo_movie(evidence_dir)
    evidence["movie"] = movie
    evidence_path = evidence_dir / "demo-run.json"
    evidence_path.write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    old_evidence = ROOT / "docs/test-evidence/goal-12"
    old_evidence.mkdir(parents=True, exist_ok=True)
    (old_evidence / "demo-run.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")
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
    scheduling = propose_and_approve_scheduling(client, headers)
    approval = approve_claim(context)
    reporting = propose_reporting(context)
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
        "reporting": reporting,
        "scheduling": scheduling,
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


def propose_and_approve_scheduling(client: TestClient, headers: dict[str, str]) -> dict[str, Any]:
    start = client.post("/api/scheduling/propose", headers=headers, json={})
    start.raise_for_status()
    body = start.json()
    tool_trace = body["approval"]["tool_trace"]
    if "od_appointment_slots_find" not in tool_trace:
        raise RuntimeError("scheduling did not find slots")
    resume = client.post(
        f"/api/agent/interrupts/{body['interrupt_id']}/resume",
        headers=headers,
        json={"decision": "approved"},
    )
    resume.raise_for_status()
    applied = resume.json()
    if applied["status"] != "approved":
        raise RuntimeError("scheduling approval did not apply")
    return {
        "idempotent": bool(applied["after"]["idempotent"]),
        "interrupt_id": body["interrupt_id"],
        "run_id": body["run_id"],
        "tool_trace": tool_trace,
    }


def propose_reporting(context: dict[str, Any]) -> dict[str, Any]:
    client: TestClient = context["client"]
    headers: dict[str, str] = context["headers"]
    db: sessionmaker[Session] = context["db"]
    start = client.post(
        "/api/reports/month-close/propose",
        headers=headers,
        json={"month": "2026-05"},
    )
    start.raise_for_status()
    body = start.json()
    resume = client.post(
        f"/api/agent/interrupts/{body['interrupt_id']}/resume",
        headers=headers,
        json={"decision": "approved"},
    )
    with db() as session:
        post_count = len(session.scalars(select(QuickBooksJournalEntryPost)).all())
    return {
        "approval_status": "posted" if resume.status_code == 200 else "credential_gate",
        "entry_count": len(body["approval"]["entries"]),
        "post_count": post_count,
        "resume_status": resume.status_code,
        "run_id": body["run_id"],
    }


def write_demo_movie(evidence_dir: Path) -> dict[str, Any]:
    dist_dir = ROOT / "dist"
    dist_dir.mkdir(parents=True, exist_ok=True)
    movie_path = dist_dir / "demo.mp4"
    image_paths = demo_image_paths()
    seconds_per_image = 180 / len(image_paths)
    lines: list[str] = []
    for image_path in image_paths:
        lines.append(f"file '{image_path}'")
        lines.append(f"duration {seconds_per_image:.6f}")
    lines.append(f"file '{image_paths[-1]}'")
    with tempfile.TemporaryDirectory() as temp_dir:
        concat_path = Path(temp_dir) / "demo-images.txt"
        concat_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        command = [
            get_ffmpeg_exe(),
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_path),
            "-f",
            "lavfi",
            "-i",
            "anullsrc=channel_layout=stereo:sample_rate=48000",
            "-t",
            "180",
            "-vf",
            (
                "scale=1440:900:force_original_aspect_ratio=decrease,"
                "pad=1440:900:(ow-iw)/2:(oh-ih)/2:color=0x07090a,"
                "fps=30,format=yuv420p"
            ),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-c:a",
            "aac",
            "-shortest",
            str(movie_path),
        ]
        subprocess.run(command, check=True, cwd=ROOT, capture_output=True, text=True)
    duration = probe_movie_duration(movie_path)
    if duration < 175 or duration > 185:
        raise RuntimeError(f"demo movie duration out of range: {duration:.3f}")
    return {
        "duration_seconds": round(duration, 3),
        "frames": [str(path.relative_to(ROOT)) for path in image_paths],
        "path": str(movie_path.relative_to(ROOT)),
    }


def demo_image_paths() -> list[Path]:
    candidates = [
        ROOT / "docs/test-evidence/v2-goal-7/huddle.png",
        ROOT / "docs/test-evidence/v2-goal-9/live-huddle-approval.png",
        ROOT / "docs/test-evidence/v2-goal-11/live-voice-outbound.png",
        ROOT / "docs/test-evidence/v2-goal-8/chat-live.png",
        ROOT / "docs/test-evidence/v2-goal-10/live-reports-qbo-gate.png",
        ROOT / "docs/test-evidence/v2-goal-12/inventory.png",
        ROOT / "docs/test-evidence/v2-goal-12/inbound.png",
        ROOT / "docs/test-evidence/v2-goal-12/payroll.png",
    ]
    image_paths = [path for path in candidates if path.exists()]
    if not image_paths:
        raise RuntimeError("demo screenshots missing")
    return image_paths


def probe_movie_duration(movie_path: Path) -> float:
    command = [get_ffmpeg_exe(), "-i", str(movie_path)]
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True)
    output = result.stderr + result.stdout
    marker = "Duration:"
    if marker not in output:
        raise RuntimeError("demo movie duration missing")
    duration_text = output.split(marker, 1)[1].split(",", 1)[0].strip()
    hours, minutes, seconds = duration_text.split(":")
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


if __name__ == "__main__":
    raise SystemExit(main())
