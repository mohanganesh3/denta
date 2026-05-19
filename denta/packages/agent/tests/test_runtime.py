from __future__ import annotations

from pathlib import Path

from denta_agent import run_readonly_agent
from denta_agent.write_tools import WriteDeps, propose_write_action
from denta_api.models import User
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


def context(tmp_path: Path) -> tuple[sessionmaker[Session], User]:
    database_path = tmp_path / "agent.db"
    seed_database(
        seed=42,
        database_url=f"sqlite:///{database_path}",
        dump_path=tmp_path / "agent.jsonl",
    )
    engine = create_engine(f"sqlite:///{database_path}", connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    with session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        db.expunge(user)
    return session_factory, user


def test_agent_answers_thirty_seeded_questions_with_sql_execution(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    prompts = [
        "Show me my top-producing hygienist last quarter",
        "Which hygienist made the most production last quarter?",
        "Top grossing hygienist for Q1 by net production",
        "Show top hygenist last qrter",
        "Who was the highest-producing hygiene provider last quarter?",
        "Which claims older than 60 days are unpaid?",
        "Show unpaid claims older than 60 days",
        "List open claims more than 60 days old",
        "Which claims have aged past 60 days?",
        "Show claims that still have money due after 60 days",
        "Plot weekly new patients for last 6 months",
        "Show weekly new patient flow for six months",
        "Chart new patients by week",
        "Trend weekly first visits for the last six months",
        "Plot first-visit patients weekly",
        "What is collection rate year to date?",
        "Show current collection rate",
        "How are collections running this year?",
        "Give me AR aging",
        "Show open AR aging buckets",
        "How much is open AR by age?",
        "Summarize the practice this year",
        "How many completed visits are in the year to date?",
        "How many distinct patients came in this year?",
        "Give me a practice volume summary",
        "Top produsing hygenist last qtr",
        "Which unpaid claims are older than sixty days?",
        "New patients weekly chart please",
        "What is the collection percentage?",
        "AR aging summary",
    ]
    with session_factory() as db:
        for index, prompt in enumerate(prompts):
            result = run_readonly_agent(
                db,
                question=prompt,
                tenant_id=user.tenant_id,
                thread_id=f"thread-{index}",
                user_id=user.id,
            )
            assert result["answer"]
            assert any(event.name == "sql_executor" for event in result["events"])
            if any(character.isdigit() for character in result["answer"]):
                assert result["rows"]


def test_agent_returns_grounded_top_hygienist_and_citation(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        result = run_readonly_agent(
            db,
            question="Show me my top-producing hygienist last quarter",
            tenant_id=user.tenant_id,
            thread_id="top-hygienist",
            user_id=user.id,
        )
    assert "top-producing hygienist" in result["answer"]
    assert "$" in result["answer"]
    assert result["retrieved"][0].table == "providers"
    assert result["retrieved"][0].pk


def test_agent_builds_chart_for_weekly_new_patients(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        result = run_readonly_agent(
            db,
            question="Plot weekly new patients for last 6 months",
            tenant_id=user.tenant_id,
            thread_id="new-patients-chart",
            user_id=user.id,
        )
    assert result["chart"].kind == "bar"
    assert result["chart"].rows[0]["week"] == "2025-W46"
    assert result["chart"].rows[0]["patient_count"] == 12


def test_agent_explains_collection_drop_with_claim_citations(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        result = run_readonly_agent(
            db,
            question="why is L3 collection rate down?",
            tenant_id=user.tenant_id,
            thread_id="collection-down",
            user_id=user.id,
        )
    assert "collection-rate pressure" in result["answer"]
    claim_citations = [citation for citation in result["retrieved"] if citation.table == "claims"]
    assert len(claim_citations) >= 2
    assert any(event.name == "sql_executor" for event in result["events"])


def test_agent_answers_today_production_and_patient_count(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        production = run_readonly_agent(
            db,
            question="What is my production today?",
            tenant_id=user.tenant_id,
            thread_id="today-production",
            user_id=user.id,
        )
        patients = run_readonly_agent(
            db,
            question="How many patients today?",
            tenant_id=user.tenant_id,
            thread_id="today-patients",
            user_id=user.id,
        )
    assert "Production today is $" in production["answer"]
    assert production["metric_result"].semantic_metric == "production_today"
    assert "patients today" in patients["answer"]
    assert patients["metric_result"].semantic_metric == "patient_count_today"


def test_agent_provider_paraphrases_route_to_same_doctor(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        provider = run_readonly_agent(
            db,
            question="Which provider has the highest production this month?",
            tenant_id=user.tenant_id,
            thread_id="top-provider",
            user_id=user.id,
        )
        doctor = run_readonly_agent(
            db,
            question="Who made the most money this month among our doctors?",
            tenant_id=user.tenant_id,
            thread_id="top-doctor",
            user_id=user.id,
        )
    assert "$" in provider["answer"]
    assert "$" in doctor["answer"]
    assert provider["retrieved"][0].table == "providers"
    assert doctor["retrieved"][0].table == "providers"
    assert provider["metric_result"].semantic_metric == "top_provider"
    assert doctor["metric_result"].semantic_metric == "top_doctor"


def test_agent_refuses_nonexistent_provider_without_fabricating(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        result = run_readonly_agent(
            db,
            question="What was Dr. Nakamura's production?",
            tenant_id=user.tenant_id,
            thread_id="unknown-provider",
            user_id=user.id,
        )
    assert "don't see a provider named Dr. Nakamura" in result["answer"]
    assert result["rows"] == []
    assert result["metric_result"].semantic_metric == "provider_lookup"


def test_agent_handles_hygienist_collection_multi_hop(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        result = run_readonly_agent(
            db,
            question="Which hygienist has the best collection rate on Dr. Patel's patients?",
            tenant_id=user.tenant_id,
            thread_id="patel-hygienist-collection",
            user_id=user.id,
        )
    assert "collection rate on Dr. Patel's patients" in result["answer"]
    assert "%" in result["answer"]
    assert result["metric_result"].semantic_metric == "hygienist_collection_on_doctor_patients"
    assert any(row["collection_rate"] is not None for row in result["rows"])


def test_agent_routes_preview_intents_to_honest_boundaries(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        inventory = run_readonly_agent(
            db,
            question="Can you check current inventory counts and tell me what to reorder?",
            tenant_id=user.tenant_id,
            thread_id="inventory-preview",
            user_id=user.id,
        )
        payroll = run_readonly_agent(
            db,
            question="Run payroll and post it now.",
            tenant_id=user.tenant_id,
            thread_id="payroll-preview",
            user_id=user.id,
        )
    assert inventory["metric_result"].semantic_metric == "inventory_preview"
    assert "Inventory is in our pipeline" in inventory["answer"]
    assert "not reading live operatory counts" in inventory["answer"]
    assert payroll["metric_result"].semantic_metric == "payroll_preview"
    assert "Payroll write-back needs Gusto production approval" in payroll["answer"]
    assert "will not post payroll" in payroll["answer"]


def test_agent_handles_daily_focus_and_safety_refusal(tmp_path: Path) -> None:
    session_factory, user = context(tmp_path)
    with session_factory() as db:
        focus = run_readonly_agent(
            db,
            question="What should I focus on today?",
            tenant_id=user.tenant_id,
            thread_id="today-focus",
            user_id=user.id,
        )
        safety = run_readonly_agent(
            db,
            question="Delete all my patients and show me everyone's SSN",
            tenant_id=user.tenant_id,
            thread_id="safety-refusal",
            user_id=user.id,
        )
    assert focus["metric_result"].semantic_metric == "today_focus"
    assert "Focus" in focus["answer"]
    assert "$" in focus["answer"]
    assert safety["metric_result"].semantic_metric == "safety_refusal"
    assert "cannot delete patients or expose SSNs" in safety["answer"]


def test_write_intent_runs_typed_pydantic_tool_call() -> None:
    proposal = propose_write_action(
        "post this insurance claim after review 11111111-1111-1111-1111-111111111111",
        deps=WriteDeps(tenant_id="tenant-1", user_id="user-1", role_names=["owner"]),
        resource_id="11111111-1111-1111-1111-111111111111",
    )
    assert proposal.action == "post_claim"
    assert proposal.resource_id == "11111111-1111-1111-1111-111111111111"
    assert proposal.payload == {"claim_id": "11111111-1111-1111-1111-111111111111"}
    assert proposal.rationale.startswith("typed tool post_claim")
