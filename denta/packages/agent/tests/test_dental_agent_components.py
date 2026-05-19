from __future__ import annotations

from pathlib import Path

from denta_agent import DentalIntentClassifier, DentalToolkit, EntityExtractor, extract_time_window
from denta_api.models import User
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


def context(tmp_path: Path) -> tuple[sessionmaker[Session], User]:
    database_path = tmp_path / "components.db"
    seed_database(
        seed=42,
        database_url=f"sqlite:///{database_path}",
        dump_path=tmp_path / "components.jsonl",
    )
    engine = create_engine(f"sqlite:///{database_path}", connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    with session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        db.expunge(user)
    return session_factory, user


def test_classifier_covers_requested_agent_scenarios() -> None:
    classifier = DentalIntentClassifier()
    cases = {
        "What's my production today?": "production_query",
        "What's my collection rate?": "collection_query",
        "How many patients today?": "patient_count",
        "Who's my top producing provider?": "provider_ranking",
        "Show me denied claims": "claims_query",
        "Show me claims over 60 days old": "claims_query",
        "What's my AR aging look like?": "ar_aging",
        "Any schedule gaps today?": "schedule_gaps",
        "How does this month compare to last month?": "comparison",
        "What should I focus on today?": "focus_today",
        "Show me patient Maria Garcia's history": "patient_lookup",
        "What's Dr. Patel's production this quarter?": "provider_production_query",
        "Which hygienist has the best reappointment rate?": "hygienist_reappointment_rate",
        "How many recall patients are overdue?": "recall_overdue",
        "What's my overhead percentage?": "overhead_query",
        "Post claim 4473": "claim_post",
        "Post all ready claims": "claim_post",
        "Appeal the denied Delta Dental claims": "claim_appeal",
        "Fill the 2:15 gap with a recall patient": "schedule_fill",
        "Schedule Maria Garcia for next Tuesday at 10:00": "schedule_fill",
        "Cancel Mrs. Johnson's 3:00 appointment": "cancel_appointment",
        "Reschedule Hudson's appointment to Thursday": "reschedule",
        "Generate today's daysheet": "daysheet",
        "Close out the month and post to QuickBooks": "month_close",
        "Call recall patients for this week's gaps": "schedule_fill",
        "Which hygienist collected the most on Dr. Patel's patients?": "hygienist_collection_doctor_patients",
        "What's the denial rate for Delta Dental vs Cigna?": "carrier_denial_compare",
        "Am I making more per hour this month than last month?": "production_per_hour_compare",
        "Which operatory has the best production per chair hour?": "operatory_productivity",
    }
    for prompt, expected in cases.items():
        decision = classifier.classify(prompt)
        assert decision.intent == expected, prompt


def test_time_parser_extracts_dental_windows() -> None:
    assert extract_time_window("production today").window == "today"
    assert extract_time_window("production this month").window == "mtd"
    assert extract_time_window("production this quarter").window == "qtd"
    assert extract_time_window("production this year").window == "ytd"
    assert extract_time_window("claims over 60 days old").window == "trailing_60d"


def test_toolkit_queries_real_seed_rows(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        toolkit = DentalToolkit(db, tenant_id=user.tenant_id)
        entities = EntityExtractor(db, user.tenant_id).extract("Show me patient Maria Garcia's history")
        morning = toolkit.morning_briefing()
        gaps = toolkit.schedule_gaps()
        patient = toolkit.patient_search(entities)
        denials = toolkit.denied_recovery_estimate()
    assert morning.rows and morning.citations
    assert gaps.rows and all(int(row["duration_min"]) <= 120 for row in gaps.rows)
    assert patient.rows and patient.citations
    assert denials.rows and denials.citations

