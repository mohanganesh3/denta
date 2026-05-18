from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Any, Literal, cast

from pydantic import BaseModel, Field
from pydantic_ai import Agent, RunContext
from pydantic_ai.messages import (
    ModelMessage,
    ModelRequest,
    ModelResponse,
    ToolCallPart,
    ToolReturnPart,
    UserPromptPart,
)
from pydantic_ai.models.function import AgentInfo, FunctionModel
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider
from qbo_client import (
    QboDentalAccountMap,
    QboPostingType,
    QboRef,
    build_daysheet_journal_entry,
)
from sqlalchemy import text
from sqlalchemy.orm import Session


class DaysheetGenerateArgs(BaseModel):
    day: date
    location_name: str = "North Park"


class DaysheetSummary(BaseModel):
    day: date
    location_name: str
    production_cents: int
    collections_cents: int
    writeoff_cents: int
    source_query: str
    source_refs: list[str]


class DaysheetGenerateResult(BaseModel):
    tool: Literal["daysheet_generate"] = "daysheet_generate"
    daysheet: DaysheetSummary


class MonthCloseBuildArgs(BaseModel):
    limit: int = 10
    month: str = "2026-05"


class MonthCloseEntry(BaseModel):
    day: date
    doc_number: str
    location_name: str
    payload: dict[str, Any]
    production_cents: int
    request_id: str
    total_debits_cents: int
    total_credits_cents: int


class MonthClosePacket(BaseModel):
    tool: Literal["month_close_build"] = "month_close_build"
    month: str
    entries: list[MonthCloseEntry]
    source_query: str
    total_debits_cents: int
    total_credits_cents: int


class QboPostArgs(BaseModel):
    packet: MonthClosePacket


class QboPostProposal(BaseModel):
    tool: Literal["qbo_journalentry_create"] = "qbo_journalentry_create"
    action: Literal["qbo_journalentry_create"] = "qbo_journalentry_create"
    before: dict[str, Any]
    after: dict[str, Any]
    idempotency_key: str
    resource_id: str


class ReportingProposal(BaseModel):
    action: Literal["qbo_journalentry_create"] = "qbo_journalentry_create"
    before: dict[str, Any]
    after: dict[str, Any]
    entries: list[dict[str, Any]]
    idempotency_key: str
    resource: Literal["qbo_journal_entries"] = "qbo_journal_entries"
    resource_id: str
    tool_trace: list[str] = Field(default_factory=list)


@dataclass(frozen=True)
class ReportingDeps:
    db: Session
    tenant_id: str
    user_id: str


def propose_month_close(
    db: Session,
    *,
    month: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    tenant_id: str,
    user_id: str,
) -> ReportingProposal:
    agent = build_reporting_agent(
        sarvam_api_key=sarvam_api_key,
        sarvam_base_url=sarvam_base_url,
    )
    result = agent.run_sync(
        f"Month: {month}\nMinimum journal entries: 10",
        deps=ReportingDeps(db=db, tenant_id=tenant_id, user_id=user_id),
    )
    return cast(ReportingProposal, result.output)


def build_reporting_agent(
    *,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
) -> Agent[ReportingDeps, ReportingProposal]:
    model = (
        OpenAIChatModel(
            "sarvam-105b",
            provider=OpenAIProvider(base_url=sarvam_base_url, api_key=sarvam_api_key),
        )
        if sarvam_api_key
        else FunctionModel(local_reporting_model, model_name="denta-local-reporting-agent")
    )
    return Agent(
        model,
        deps_type=ReportingDeps,
        instructions=(
            "You are ReportingAgent. Generate a daysheet, build a month-close packet, then call "
            "the QBO journal-entry proposal tool. Every financial write must stop for HITL."
        ),
        output_type=ReportingProposal,
        tools=[daysheet_generate, month_close_build, qbo_journalentry_create],
    )


def daysheet_generate(
    ctx: RunContext[ReportingDeps],
    payload: DaysheetGenerateArgs,
) -> DaysheetGenerateResult:
    daysheet = daysheet_for_day(ctx.deps.db, ctx.deps.tenant_id, payload)
    return DaysheetGenerateResult(daysheet=daysheet)


def month_close_build(
    ctx: RunContext[ReportingDeps],
    payload: MonthCloseBuildArgs,
) -> MonthClosePacket:
    return month_close_packet(ctx.deps.db, ctx.deps.tenant_id, payload)


def qbo_journalentry_create(
    ctx: RunContext[ReportingDeps],
    payload: QboPostArgs,
) -> QboPostProposal:
    packet = payload.packet
    key = month_close_key(ctx.deps.tenant_id, packet.month, packet.entries)
    after = {
        "entry_count": len(packet.entries),
        "entries": [entry.model_dump(mode="json") for entry in packet.entries],
        "month": packet.month,
        "source_query": packet.source_query,
        "total_credits_cents": packet.total_credits_cents,
        "total_debits_cents": packet.total_debits_cents,
    }
    return QboPostProposal(
        after=after,
        before={"posted_entries": 0},
        idempotency_key=key,
        resource_id=key,
    )


def local_reporting_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    daysheet_result = last_tool_return(messages, "daysheet_generate", DaysheetGenerateResult)
    packet_result = last_tool_return(messages, "month_close_build", MonthClosePacket)
    post_result = last_tool_return(messages, "qbo_journalentry_create", QboPostProposal)
    prompt = user_prompt_from_messages(messages)
    month = month_from_prompt(prompt)
    if post_result is not None:
        return ModelResponse(
            parts=[
                ToolCallPart(
                    info.output_tools[0].name,
                    ReportingProposal(
                        after=post_result.after,
                        before=post_result.before,
                        entries=post_result.after["entries"],
                        idempotency_key=post_result.idempotency_key,
                        resource_id=post_result.resource_id,
                        tool_trace=[
                            "daysheet_generate",
                            "month_close_build",
                            "qbo_journalentry_create",
                        ],
                    ).model_dump(mode="json"),
                )
            ]
        )
    if daysheet_result is None:
        return ModelResponse(
            parts=[
                ToolCallPart(
                    "daysheet_generate",
                    {"payload": {"day": f"{month}-01", "location_name": "North Park"}},
                )
            ]
        )
    if packet_result is None:
        return ModelResponse(
            parts=[
                ToolCallPart(
                    "month_close_build",
                    {"payload": {"limit": 10, "month": month}},
                )
            ]
        )
    return ModelResponse(
        parts=[
            ToolCallPart(
                "qbo_journalentry_create",
                {"payload": {"packet": packet_result.model_dump(mode="json")}},
            )
        ]
    )


def daysheet_for_day(db: Session, tenant_id: str, payload: DaysheetGenerateArgs) -> DaysheetSummary:
    rows = db.execute(
        text(
            """
            select l.type, sum(l.amount_cents) as amount_cents, count(*) as row_count
            from ledger_entries l
            where l.tenant_id = :tenant_id and date(l.posted_at) = :day
            group by l.type
            """
        ),
        {"day": payload.day.isoformat(), "tenant_id": tenant_id},
    ).mappings().all()
    totals = {str(row["type"]): int(row["amount_cents"] or 0) for row in rows}
    return DaysheetSummary(
        collections_cents=totals.get("payment", 0),
        day=payload.day,
        location_name=payload.location_name,
        production_cents=totals.get("charge", 0),
        source_query="ledger_entries grouped by posted_at date",
        source_refs=[f"ledger_entries:{payload.day.isoformat()}:{row['type']}" for row in rows],
        writeoff_cents=totals.get("writeoff", 0),
    )


def month_close_packet(
    db: Session,
    tenant_id: str,
    payload: MonthCloseBuildArgs,
) -> MonthClosePacket:
    rows = db.execute(
        text(
            """
            select date(l.posted_at) as day,
                   coalesce(loc.name, 'North Park') as location_name,
                   sum(case
                       when l.type = 'charge' then l.amount_cents
                       else 0
                   end) as production_cents,
                   sum(case
                       when l.type = 'payment' then l.amount_cents
                       else 0
                   end) as collections_cents,
                   sum(case
                       when l.type = 'writeoff' then l.amount_cents
                       else 0
                   end) as writeoff_cents
            from ledger_entries l
            left join procedures p on p.id = l.reference_id and l.reference_type = 'procedure'
            left join appointments a on a.id = p.appointment_id
            left join operatories op on op.id = a.operatory_id
            left join locations loc on loc.id = op.location_id
            where l.tenant_id = :tenant_id
              and l.posted_at >= :month_start
              and l.posted_at < :month_end
            group by date(l.posted_at), coalesce(loc.name, 'North Park')
            having production_cents > 0
            order by day, location_name
            limit :limit
            """
        ),
        {
            "limit": payload.limit,
            "month_end": next_month(payload.month),
            "month_start": f"{payload.month}-01",
            "tenant_id": tenant_id,
        },
    ).mappings().all()
    account_map = default_account_map()
    entries: list[MonthCloseEntry] = []
    total_debits = 0
    total_credits = 0
    for row in rows:
        day = date.fromisoformat(str(row["day"]))
        location_name = str(row["location_name"])
        production = int(row["production_cents"] or 0)
        collections = int(row["collections_cents"] or 0)
        writeoff = int(row["writeoff_cents"] or 0)
        entry = build_daysheet_journal_entry(
            account_map=account_map,
            doc_number=f"DENTA-{location_name[:8].upper()}-{day.isoformat()}",
            insurance_collections_cents=0,
            location_name=location_name,
            patient_collections_cents=collections,
            production_cents=production,
            txn_date=day,
            writeoff_cents=writeoff,
        )
        debits, credits = entry_totals(entry.model_dump(by_alias=True, mode="json"))
        total_debits += debits
        total_credits += credits
        entries.append(
            MonthCloseEntry(
                day=day,
                doc_number=entry.doc_number or f"DENTA-{day.isoformat()}",
                location_name=location_name,
                payload=entry.model_dump(by_alias=True, exclude_none=True, mode="json"),
                production_cents=production,
                request_id=request_id_for_entry(tenant_id, payload.month, day, location_name),
                total_credits_cents=credits,
                total_debits_cents=debits,
            )
        )
    return MonthClosePacket(
        entries=entries,
        month=payload.month,
        source_query="ledger_entries -> procedures -> appointments -> locations month close",
        total_credits_cents=total_credits,
        total_debits_cents=total_debits,
    )


def default_account_map() -> QboDentalAccountMap:
    return QboDentalAccountMap(
        accounts_receivable=QboRef(value="14", name="Accounts Receivable"),
        insurance_payments=QboRef(value="12", name="Insurance Payments"),
        patient_payments=QboRef(value="11", name="Patient Payments"),
        ppo_writeoffs=QboRef(value="15", name="PPO Write-offs"),
        production_income=QboRef(value="10", name="Production Income"),
        undeposited_funds=QboRef(value="13", name="Undeposited Funds"),
    )


def entry_totals(payload: dict[str, Any]) -> tuple[int, int]:
    debits = 0
    credits = 0
    for line in payload.get("Line", []):
        if not isinstance(line, dict):
            continue
        detail = line.get("JournalEntryLineDetail")
        if not isinstance(detail, dict):
            continue
        amount = cents_from_decimal(Decimal(str(line.get("Amount", "0"))))
        if detail.get("PostingType") == QboPostingType.debit:
            debits += amount
        if detail.get("PostingType") == QboPostingType.credit:
            credits += amount
    return debits, credits


def cents_from_decimal(value: Decimal) -> int:
    return int(value * Decimal(100))


def month_from_prompt(prompt: str) -> str:
    marker = "Month:"
    for line in prompt.splitlines():
        if line.startswith(marker):
            return line.removeprefix(marker).strip()
    return "2026-05"


def next_month(month: str) -> str:
    year, number = (int(part) for part in month.split("-"))
    if number == 12:
        return f"{year + 1}-01-01"
    return f"{year}-{number + 1:02d}-01"


def request_id_for_entry(tenant_id: str, month: str, day: date, location_name: str) -> str:
    raw = f"{tenant_id}|{month}|{day.isoformat()}|{location_name}"
    return f"denta-{hashlib.sha256(raw.encode('utf-8')).hexdigest()[:24]}"


def month_close_key(tenant_id: str, month: str, entries: list[MonthCloseEntry]) -> str:
    raw = "|".join([tenant_id, month, *[entry.request_id for entry in entries]])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def last_tool_return(
    messages: list[ModelMessage],
    tool_name: str,
    model: type[DaysheetGenerateResult] | type[MonthClosePacket] | type[QboPostProposal],
):
    for message in reversed(messages):
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, ToolReturnPart) and part.tool_name == tool_name:
                    return model.model_validate(part.content)
    return None


def user_prompt_from_messages(messages: list[ModelMessage]) -> str:
    for message in messages:
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, UserPromptPart):
                    return str(part.content)
    return ""
