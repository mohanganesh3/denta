from __future__ import annotations

import base64
import json
from datetime import date

import httpx
import pytest
from pydantic import SecretStr
from qbo_client import (
    QboDentalAccountMap,
    QboOAuthConfig,
    QboPostingType,
    QboRef,
    QuickBooksClient,
    QuickBooksOAuthClient,
    build_daysheet_journal_entry,
    service_item_name,
)


class StaticTransport(httpx.AsyncBaseTransport):
    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if request.url.path.endswith("/tokens/bearer"):
            return json_response(
                request,
                {
                    "access_token": "access-123",
                    "refresh_token": "refresh-456",
                    "expires_in": 3600,
                    "token_type": "bearer",
                },
            )
        if request.method == "POST" and request.url.path.endswith("/journalentry"):
            body = json.loads(request.content.decode())
            return json_response(
                request,
                {
                    "JournalEntry": {
                        "Id": "91",
                        "SyncToken": "0",
                        "TxnDate": body["TxnDate"],
                        "DocNumber": body["DocNumber"],
                        "Line": body["Line"],
                    }
                },
            )
        return httpx.Response(status_code=404, request=request)


def json_response(request: httpx.Request, payload: object) -> httpx.Response:
    return httpx.Response(
        status_code=200,
        content=json.dumps(payload).encode(),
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
async def test_oauth_round_trip_uses_intuit_basic_auth_and_scope() -> None:
    transport = StaticTransport()
    config = QboOAuthConfig(
        client_id="client-id",
        client_secret=SecretStr("client-secret"),
        redirect_uri="http://localhost:3000/api/auth/intuit/callback",
    )
    async with QuickBooksOAuthClient(
        config=config,
        client=httpx.AsyncClient(transport=transport),
    ) as oauth:
        url = oauth.authorization_url("state-123")
        tokens = await oauth.exchange_code("auth-code")

    token_request = transport.requests[0]
    expected_auth = base64.b64encode(b"client-id:client-secret").decode()
    assert "scope=com.intuit.quickbooks.accounting" in url
    assert tokens.access_token.get_secret_value() == "access-123"
    assert token_request.headers["Authorization"] == f"Basic {expected_auth}"
    assert b"grant_type=authorization_code" in token_request.content


@pytest.mark.asyncio
async def test_journal_entry_create_uses_minor_version_and_request_id() -> None:
    transport = StaticTransport()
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
    async with QuickBooksClient(
        base_url="https://sandbox-quickbooks.api.intuit.com",
        realm_id="123456",
        access_token="access-123",
        minor_version=75,
        client=httpx.AsyncClient(transport=transport),
    ) as qbo:
        posted = await qbo.create_journal_entry(entry, request_id="denta-je-001")

    request = transport.requests[0]
    assert posted.id == "91"
    assert request.url.params["minorversion"] == "75"
    assert request.url.params["requestid"] == "denta-je-001"
    assert request.headers["Authorization"] == "Bearer access-123"
    assert json.loads(request.content.decode())["Line"][0]["DetailType"] == "JournalEntryLineDetail"


def test_dental_mapping_balances_daysheet_entry() -> None:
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
    debits = sum(
        line.amount
        for line in entry.line
        if line.journal_entry_line_detail.posting_type == QboPostingType.debit
    )
    credits = sum(
        line.amount
        for line in entry.line
        if line.journal_entry_line_detail.posting_type == QboPostingType.credit
    )
    assert debits == credits
    assert service_item_name(cdt_code="D2740", provider_name="Dr. Chen") == (
        "D2740 Production Income:Dr. Chen"
    )
