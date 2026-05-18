from __future__ import annotations

from datetime import date
from pathlib import Path

from denta_agent.voice import (
    hand_back_voice_call,
    record_voice_context_switch,
    record_voice_takeover,
    start_voice_call,
)
from denta_api.models import User
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


def context(tmp_path: Path) -> tuple[sessionmaker[Session], User]:
    database_path = tmp_path / "voice.db"
    seed_database(
        seed=42,
        database_url=f"sqlite:///{database_path}",
        dump_path=tmp_path / "voice.jsonl",
    )
    engine = create_engine(f"sqlite:///{database_path}", connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    with session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        db.expunge(user)
    return session_factory, user


def test_voice_agent_runs_typed_call_and_booking_tools(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    target_date = date(2026, 6, 12)
    with session_factory() as db:
        start = start_voice_call(
            db,
            call_id="call-agent-test",
            target_date=target_date,
            tenant_id=user.tenant_id,
            user_id=user.id,
        )
        takeover = record_voice_takeover(
            db,
            call_id=start.call_id,
            patient_id=str(start.patient_id),
            target_date=target_date,
            tenant_id=user.tenant_id,
            user_id=user.id,
        )
        context_switch = record_voice_context_switch(
            db,
            call_id=start.call_id,
            patient_id=str(start.patient_id),
            target_date=target_date,
            tenant_id=user.tenant_id,
            user_id=user.id,
        )
        handback = hand_back_voice_call(
            db,
            call_id=start.call_id,
            patient_id=str(start.patient_id),
            target_date=target_date,
            tenant_id=user.tenant_id,
            user_id=user.id,
        )
    assert start.tool_trace == ["recall_score_batch", "call_start"]
    assert takeover.tool_trace == ["call_takeover"]
    assert context_switch.tool_trace == ["call_transcript_get"]
    assert "schedule_book" not in context_switch.tool_trace
    assert handback.tool_trace == ["call_transcript_get", "schedule_book"]
    assert handback.action == "appointment_book"
    assert handback.after["patient_id"] == start.patient_id
