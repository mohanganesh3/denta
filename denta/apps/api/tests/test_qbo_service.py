from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import httpx
import pytest
from denta_api.models import Base, Tenant
from denta_api.services.qbo import QuickBooksJournalEntryPoster
from qbo_client import QboDentalAccountMap, QboRef, QuickBooksClient, build_daysheet_journal_entry
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker


class JournalEntryTransport(httpx.AsyncBaseTransport):
    def __init__(self) -> None:
        self.calls = 0
        self.request_ids: list[str] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.calls += 1
        self.request_ids.append(request.url.params["requestid"])
        body = json.loads(request.content.decode())
        return httpx.Response(
            status_code=200,
            content=json.dumps(
                {
                    "JournalEntry": {
                        "Id": "je-8891",
                        "SyncToken": "0",
                        "DocNumber": body["DocNumber"],
                        "Line": body["Line"],
                    }
                }
            ).encode(),
            headers={"Content-Type": "application/json"},
            request=request,
        )


def account_map() -> QboDentalAccountMap:
    return QboDentalAccountMap(
        production_income=QboRef(value="10", name="Production Income"),
        patient_payments=QboRef(value="11", name="Patient Payments"),
        insurance_payments=QboRef(value="12", name="Insurance Payments"),
        undeposited_funds=QboRef(value="13", name="Undeposited Funds"),
        accounts_receivable=QboRef(value="14", name="Accounts Receivable"),
        ppo_writeoffs=QboRef(value="15", name="PPO Write-offs"),
    )


@pytest.mark.asyncio
async def test_journal_entry_poster_reuses_existing_request_id(tmp_path: Path) -> None:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'goal5.db'}",
        connect_args={"check_same_thread": False},
    )
    session_factory: sessionmaker[Session] = sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
    )
    Base.metadata.create_all(engine)
    transport = JournalEntryTransport()
    entry = build_daysheet_journal_entry(
        account_map=account_map(),
        txn_date=date(2026, 5, 19),
        doc_number="DENTA-L3-2026-05-19",
        production_cents=920000,
        patient_collections_cents=380000,
        insurance_collections_cents=400000,
        writeoff_cents=20000,
        location_name="L3",
    )
    with session_factory() as db:
        tenant = Tenant(slug="north-park", name="North Park Dental")
        db.add(tenant)
        db.commit()
        tenant_id = tenant.id
        poster = QuickBooksJournalEntryPoster(db)
        first = await poster.post(
            tenant_id=tenant_id,
            realm_id="123456",
            request_id="denta-je-001",
            entry=entry,
            client=qbo_client(transport),
        )
        second = await poster.post(
            tenant_id=tenant_id,
            realm_id="123456",
            request_id="denta-je-001",
            entry=entry,
            client=qbo_client(transport),
        )

    assert first.qbo_id == "je-8891"
    assert second.qbo_id == "je-8891"
    assert second.reused_existing is True
    assert transport.calls == 1
    assert transport.request_ids == ["denta-je-001"]


def qbo_client(transport: JournalEntryTransport) -> QuickBooksClient:
    return QuickBooksClient(
        base_url="https://sandbox-quickbooks.api.intuit.com",
        realm_id="123456",
        access_token="access-123",
        minor_version=75,
        client=httpx.AsyncClient(transport=transport),
    )
