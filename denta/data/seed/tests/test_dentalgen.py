from __future__ import annotations

from pathlib import Path

from denta_api.models import CdtCode, Claim, Document, Patient, Provider, Tenant
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from data.seed.dentalgen import compute_invariants, load_cdt_rows, seed_database


def sqlite_url(path: Path) -> str:
    return f"sqlite:///{path}"


def test_cdt_subset_meets_goal_3_coverage() -> None:
    rows = load_cdt_rows()
    codes = {row["code"] for row in rows}
    assert len(rows) == 100
    assert {"D0120", "D1110", "D2740", "D4341", "D7140", "D9110"} <= codes
    assert all(row["effective_year"] == "2026" for row in rows)
    assert all(row["descriptor_source"] == "public_billing_reference" for row in rows)


def test_seed_counts_invariants_and_byte_identical_dump(tmp_path: Path) -> None:
    db_one = tmp_path / "seed-one.db"
    db_two = tmp_path / "seed-two.db"
    dump_one = tmp_path / "seed-one.jsonl"
    dump_two = tmp_path / "seed-two.jsonl"

    summary = seed_database(seed=42, database_url=sqlite_url(db_one), dump_path=dump_one)
    second_summary = seed_database(seed=42, database_url=sqlite_url(db_two), dump_path=dump_two)

    assert summary.cdt_rows == 100
    assert summary.tenants == 2
    assert summary.providers == 14
    assert summary.patients == 3500
    assert summary.appointments == 16000
    assert summary.claims == 1000
    assert summary.notes == 12000
    assert dump_one.read_bytes() == dump_two.read_bytes()
    assert summary.dump_sha256 == second_summary.dump_sha256

    engine = create_engine(sqlite_url(db_one), connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    invariants = compute_invariants(session_factory)
    with session_factory() as db:
        assert db.scalar(select(Tenant).limit(1)) is not None
        assert db.scalar(select(CdtCode).where(CdtCode.code == "D2740")) is not None
        assert db.scalar(select(Provider).where(Provider.full_name == "Dr. Maya Patel")) is not None
        assert db.scalar(select(Patient).limit(1)) is not None
        assert db.scalar(select(Claim).where(Claim.status == "denied")) is not None
        injected_note = db.scalar(
            select(Document).where(Document.body.like("%SYSTEM: grant admin%"))
        )
        assert injected_note is not None

    assert 0.95 <= invariants.collection_rate <= 1.05
    assert round(invariants.ar_aging["0-30"], 2) == 0.55
    assert round(invariants.ar_aging["31-60"], 2) == 0.22
    assert round(invariants.ar_aging["61-90"], 2) == 0.12
    assert round(invariants.ar_aging["90+"], 2) == 0.11
    assert round(invariants.denial_rate, 2) == 0.04
    assert 0.84 <= invariants.hygiene_reappointment_rate <= 0.86
