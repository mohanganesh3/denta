from __future__ import annotations

from pathlib import Path

from denta_agent.reporting import propose_month_close
from denta_api.models import User
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


def context(tmp_path: Path) -> tuple[sessionmaker[Session], User]:
    database_path = tmp_path / "reporting.db"
    seed_database(
        seed=42,
        database_url=f"sqlite:///{database_path}",
        dump_path=tmp_path / "reporting.jsonl",
    )
    engine = create_engine(f"sqlite:///{database_path}", connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    with session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        db.expunge(user)
    return session_factory, user


def test_reporting_agent_runs_typed_month_close_tools(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        proposal = propose_month_close(
            db,
            month="2026-05",
            tenant_id=user.tenant_id,
            user_id=user.id,
        )
    assert proposal.action == "qbo_journalentry_create"
    assert proposal.tool_trace == [
        "daysheet_generate",
        "month_close_build",
        "qbo_journalentry_create",
    ]
    assert len(proposal.entries) >= 10
    assert proposal.after["total_debits_cents"] == proposal.after["total_credits_cents"]
