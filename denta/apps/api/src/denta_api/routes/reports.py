from __future__ import annotations

from typing import Annotated, Any

from denta_agent import propose_month_close
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import (
    AgentInterrupt,
    AgentRun,
    QuickBooksJournalEntryPost,
    User,
    new_id,
    utc_now,
)
from denta_api.observability import emit_agent_event
from denta_api.routes.agent import enforce_action, interrupt_for_approval, resolve_thread
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/reports", tags=["reports"])


class MonthCloseProposalRequest(BaseModel):
    month: str = "2026-05"
    thread_id: str | None = None


class ReportMoneyLine(BaseModel):
    collections_cents: int
    production_cents: int
    source_query: str
    writeoff_cents: int


class DaysheetPreview(ReportMoneyLine):
    day: str


class MonthClosePreview(ReportMoneyLine):
    balanced: bool
    entry_count: int
    month: str
    qbo_status: str


class PnLPreview(BaseModel):
    collections_cents: int
    expense_cents: int
    net_income_cents: int
    overhead_pct: float
    production_cents: int
    source_query: str
    writeoff_cents: int


class ARAgingPreview(BaseModel):
    amount_cents: int
    bucket: str
    claim_count: int


class ProviderCompensationPreview(BaseModel):
    compensation_cents: int
    provider: str
    production_cents: int
    rate: float


class ReportRunPreview(BaseModel):
    export: str
    qbo_status: str
    run_id: str
    source_systems: str
    status: str
    type: str


class ReportsSummaryResponse(BaseModel):
    ar_aging: list[ARAgingPreview]
    daysheet: DaysheetPreview
    month_close: MonthClosePreview
    pnl: PnLPreview
    provider_compensation: list[ProviderCompensationPreview]
    recent_runs: list[ReportRunPreview]


@router.get("/summary", response_model=ReportsSummaryResponse)
def reports_summary(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    month: Annotated[str, Query()] = "2026-05",
) -> ReportsSummaryResponse:
    month_totals = ledger_totals(db, tenant_id=user.tenant_id, month=month)
    latest_day = db.execute(
        text(
            """
            select max(date(posted_at)) as day
            from ledger_entries
            where tenant_id = :tenant_id
              and posted_at >= :month_start
              and posted_at < :month_end
            """
        ),
        {
            "month_end": next_month(month),
            "month_start": f"{month}-01",
            "tenant_id": user.tenant_id,
        },
    ).mappings().one()
    day = str(latest_day["day"] or f"{month}-01")
    day_totals = ledger_totals(db, tenant_id=user.tenant_id, month=month, day=day)
    qbo_count = db.query(QuickBooksJournalEntryPost).filter_by(tenant_id=user.tenant_id).count()
    packet = propose_month_close(
        db,
        month=month,
        sarvam_api_key=None,
        tenant_id=user.tenant_id,
        user_id=user.id,
    )
    entry_count = int(packet.after["entry_count"])
    balanced = packet.after["total_debits_cents"] == packet.after["total_credits_cents"]
    qbo_status = "posted" if qbo_count else "credentials required"
    return ReportsSummaryResponse(
        ar_aging=ar_aging_preview(db, tenant_id=user.tenant_id, as_of=day),
        daysheet=DaysheetPreview(day=day, **day_totals),
        month_close=MonthClosePreview(
            balanced=balanced,
            entry_count=entry_count,
            month=month,
            qbo_status=qbo_status,
            **month_totals,
        ),
        pnl=pnl_preview(month_totals),
        provider_compensation=provider_compensation_preview(
            db,
            tenant_id=user.tenant_id,
            month=month,
        ),
        recent_runs=[
            ReportRunPreview(
                export="PDF",
                qbo_status="not posted",
                run_id=f"day-{day}",
                source_systems="Practice ledger",
                status="complete",
                type="Daysheet",
            ),
            ReportRunPreview(
                export="PDF",
                qbo_status=qbo_status,
                run_id=f"close-{month}",
                source_systems="Practice ledger, QuickBooks",
                status="needs HITL",
                type="Month close",
            ),
            ReportRunPreview(
                export="On screen",
                qbo_status="not posted",
                run_id=f"pnl-{month}",
                source_systems="Practice ledger",
                status="complete",
                type="P&L",
            ),
            ReportRunPreview(
                export="On screen",
                qbo_status="not posted",
                run_id=f"ar-{month}",
                source_systems="Claims",
                status="complete",
                type="AR aging",
            ),
        ],
    )


@router.post("/month-close/propose")
def propose_month_close_posting(
    payload: MonthCloseProposalRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    thread = resolve_thread(db, user=user, thread_id=payload.thread_id)
    proposal = propose_month_close(
        db,
        month=payload.month,
        sarvam_api_key=settings.sarvam_api_key if settings.agent_live_sarvam else None,
        tenant_id=user.tenant_id,
        user_id=user.id,
    )
    if len(proposal.entries) < 10:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Month-close packet requires at least ten source-backed journal entries.",
        )
    approval = {
        "action": proposal.action,
        "after": proposal.after,
        "before": proposal.before,
        "diff": {"after": proposal.after, "before": proposal.before},
        "entries": proposal.entries,
        "idempotency_key": proposal.idempotency_key,
        "permission": "post",
        "resource": proposal.resource,
        "resource_id": proposal.resource_id,
        "tool_trace": proposal.tool_trace,
    }
    enforce_action(user, approval)
    graph_pause = interrupt_for_approval(approval)
    run = AgentRun(
        id=new_id(),
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        status="interrupted",
        started_at=utc_now(),
        completed_at=None,
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(run)
    db.flush()
    pending = AgentInterrupt(
        id=new_id(),
        tenant_id=user.tenant_id,
        run_id=run.id,
        status="pending",
        value=approval,
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(pending)
    db.commit()
    emit_agent_event(
        "mutation_interrupted",
        action=approval["action"],
        run_id=run.id,
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
    )
    return {
        "approval": approval,
        "interrupt_id": pending.id,
        "langgraph": graph_pause,
        "run_id": run.id,
        "status": "interrupted",
    }


@router.get("/month-close/pdf")
def month_close_pdf(month: Annotated[str, Query()] = "2026-05") -> Response:
    title = f"Denta month-close packet {month}"
    body = "\n".join(
        [
            title,
            "Daysheet journal entries are generated from ledger entries.",
            "QuickBooks posting requires HITL approval and sandbox credentials.",
        ]
    )
    return Response(
        content=minimal_pdf(title=title, body=body),
        media_type="application/pdf",
        headers={"content-disposition": f'inline; filename="denta-month-close-{month}.pdf"'},
    )


@router.get("/daysheet/pdf")
def daysheet_pdf(date: Annotated[str, Query()] = "2026-05-22") -> Response:
    title = f"Denta daysheet {date}"
    body = "\n".join(
        [
            title,
            "Production, collections, adjustments, and write-offs are summarized for daily close.",
            "Financial posting stays paused until approval.",
        ]
    )
    return Response(
        content=minimal_pdf(title=title, body=body),
        media_type="application/pdf",
        headers={"content-disposition": f'inline; filename="denta-daysheet-{date}.pdf"'},
    )


def minimal_pdf(*, title: str, body: str) -> bytes:
    text = f"{title}\\n\\n{body}".replace("(", "[").replace(")", "]")
    stream = f"BT /F1 12 Tf 72 740 Td ({text}) Tj ET"
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        (
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>"
        ),
        f"<< /Length {len(stream.encode())} >>\nstream\n{stream}\nendstream".encode(),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    chunks = [b"%PDF-1.4\n"]
    offsets = [0]
    for index, item in enumerate(objects, start=1):
        offsets.append(sum(len(chunk) for chunk in chunks))
        chunks.append(f"{index} 0 obj\n".encode())
        chunks.append(item)
        chunks.append(b"\nendobj\n")
    startxref = sum(len(chunk) for chunk in chunks)
    xref = [b"xref\n", f"0 {len(objects) + 1}\n".encode(), b"0000000000 65535 f \n"]
    for offset in offsets[1:]:
        xref.append(f"{offset:010d} 00000 n \n".encode())
    chunks.extend(xref)
    trailer = (
        f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\n"
        f"startxref\n{startxref}\n%%EOF\n"
    )
    chunks.append(trailer.encode())
    return b"".join(chunks)


def ledger_totals(
    db: Session, *, tenant_id: str, month: str, day: str | None = None
) -> dict[str, int | str]:
    day_filter = "and date(l.posted_at) = :day" if day else ""
    rows = db.execute(
        text(
            f"""
            select l.type, sum(l.amount_cents) as amount_cents
            from ledger_entries l
            where l.tenant_id = :tenant_id
              and l.posted_at >= :month_start
              and l.posted_at < :month_end
              {day_filter}
            group by l.type
            """
        ),
        {
            "day": day,
            "month_end": next_month(month),
            "month_start": f"{month}-01",
            "tenant_id": tenant_id,
        },
    ).mappings().all()
    totals = {str(row["type"]): int(row["amount_cents"] or 0) for row in rows}
    return {
        "collections_cents": totals.get("payment", 0),
        "expense_cents": totals.get("expense", 0),
        "production_cents": totals.get("charge", 0),
        "source_query": "ledger_entries grouped by type, posted_at, and tenant_id",
        "writeoff_cents": totals.get("writeoff", 0),
    }


def pnl_preview(totals: dict[str, int | str]) -> PnLPreview:
    collections = int(totals.get("collections_cents", 0))
    expenses = int(totals.get("expense_cents", 0))
    writeoffs = int(totals.get("writeoff_cents", 0))
    production = int(totals.get("production_cents", 0))
    net_income = collections - expenses - writeoffs
    overhead_pct = round(expenses / collections, 4) if collections else 0
    return PnLPreview(
        collections_cents=collections,
        expense_cents=expenses,
        net_income_cents=net_income,
        overhead_pct=overhead_pct,
        production_cents=production,
        source_query=str(totals.get("source_query", "ledger_entries grouped by month")),
        writeoff_cents=writeoffs,
    )


def ar_aging_preview(db: Session, *, tenant_id: str, as_of: str) -> list[ARAgingPreview]:
    rows = db.execute(
        text(
            """
            select
              case
                when EXTRACT(EPOCH FROM (:as_of - c.submitted_at)) / 86400 <= 30 then '0-30'
                when EXTRACT(EPOCH FROM (:as_of - c.submitted_at)) / 86400 <= 60 then '31-60'
                when EXTRACT(EPOCH FROM (:as_of - c.submitted_at)) / 86400 <= 90 then '61-90'
                else '90+'
              end as bucket,
              count(*) as claim_count,
              sum(c.total_billed_cents - c.total_paid_cents) as amount_cents
            from claims c
            where c.tenant_id = :tenant_id
              and c.status not in ('paid', 'closed')
              and c.total_billed_cents > c.total_paid_cents
              and c.submitted_at is not null
            group by bucket
            """
        ),
        {"as_of": as_of, "tenant_id": tenant_id},
    ).mappings().all()
    order = {"0-30": 0, "31-60": 1, "61-90": 2, "90+": 3}
    buckets = [
        ARAgingPreview(
            amount_cents=int(row["amount_cents"] or 0),
            bucket=str(row["bucket"]),
            claim_count=int(row["claim_count"] or 0),
        )
        for row in rows
    ]
    return sorted(buckets, key=lambda item: order.get(item.bucket, 99))


def provider_compensation_preview(
    db: Session, *, tenant_id: str, month: str
) -> list[ProviderCompensationPreview]:
    rows = db.execute(
        text(
            """
            select p.full_name, p.type, sum(pr.fee_cents) as production_cents
            from procedures pr
            join providers p on p.id = pr.provider_id
            where pr.tenant_id = :tenant_id
              and pr.posted_at >= :month_start
              and pr.posted_at < :month_end
            group by p.id, p.full_name, p.type
            order by production_cents desc
            limit 8
            """
        ),
        {
            "month_end": next_month(month),
            "month_start": f"{month}-01",
            "tenant_id": tenant_id,
        },
    ).mappings().all()
    providers: list[ProviderCompensationPreview] = []
    for row in rows:
        rate = 0.32 if row["type"] == "dentist" else 0.18
        production = int(row["production_cents"] or 0)
        providers.append(
            ProviderCompensationPreview(
                compensation_cents=int(production * rate),
                provider=str(row["full_name"]),
                production_cents=production,
                rate=rate,
            )
        )
    return providers


def next_month(month: str) -> str:
    year, number = (int(part) for part in month.split("-"))
    if number == 12:
        return f"{year + 1}-01-01"
    return f"{year}-{number + 1:02d}-01"
