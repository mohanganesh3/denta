from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta
from enum import StrEnum
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, distinct, func, select
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import (
    Appointment,
    Claim,
    ClaimProcedure,
    LedgerEntry,
    Operatory,
    Patient,
    Procedure,
    Provider,
    RecallTarget,
    TreatmentPlan,
    User,
)
from denta_api.schemas import (
    DashboardContextResponse,
    DashboardScheduleGap,
    DashboardTrendPoint,
    DashboardWeekDay,
    KpiDatum,
    KpiSummaryResponse,
    KpiValue,
    ProviderScorecardResponse,
)

router = APIRouter(prefix="/api/kpis", tags=["kpis"])

MetricBuilder = Callable[
    [Session, User, datetime, datetime, datetime, datetime, str | None, str | None],
    KpiDatum,
]


class KpiRange(StrEnum):
    ytd = "ytd"
    qtd = "qtd"
    mtd = "mtd"
    trailing_90d = "trailing_90d"


METRICS: dict[str, MetricBuilder] = {}


def metric(name: str) -> Callable[[MetricBuilder], MetricBuilder]:
    def decorator(builder: MetricBuilder) -> MetricBuilder:
        METRICS[name] = builder
        return builder

    return decorator


@router.get("/summary", response_model=KpiSummaryResponse)
def summary(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    range_key: Annotated[KpiRange, Query(alias="range")] = KpiRange.trailing_90d,
    location_id: str | None = None,
    provider_id: str | None = None,
) -> KpiSummaryResponse:
    start, end, prior_start, prior_end = period_bounds(db, user, range_key)
    return KpiSummaryResponse(
        range=range_key.value,
        kpis={
            name: builder(db, user, start, end, prior_start, prior_end, location_id, provider_id)
            for name, builder in METRICS.items()
        },
    )


@router.get("/provider-scorecards", response_model=ProviderScorecardResponse)
def provider_scorecards(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    range_key: Annotated[KpiRange, Query(alias="range")] = KpiRange.trailing_90d,
    location_id: str | None = None,
) -> ProviderScorecardResponse:
    start, end, _, _ = period_bounds(db, user, range_key)
    hours = duration_hours(db)
    stmt = (
        select(
            Provider.id,
            Provider.full_name,
            Provider.type,
            Provider.hourly_target_production_cents,
            func.coalesce(func.sum(Procedure.fee_cents), 0).label("production"),
            func.count(distinct(Appointment.id)).label("visits"),
            func.coalesce(func.sum(hours), 0.0).label("hours"),
        )
        .select_from(Provider)
        .join(Appointment, Appointment.provider_id == Provider.id)
        .join(Procedure, Procedure.appointment_id == Appointment.id)
        .where(
            Provider.tenant_id == user.tenant_id,
            Appointment.status == "completed",
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
        )
        .group_by(
            Provider.id,
            Provider.full_name,
            Provider.type,
            Provider.hourly_target_production_cents,
        )
        .order_by(func.coalesce(func.sum(Procedure.fee_cents), 0).desc())
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    rows = db.execute(stmt).all()
    return ProviderScorecardResponse(
        range=range_key.value,
        providers=[
            {
                "provider_id": provider_id,
                "full_name": full_name,
                "provider_type": provider_type,
                "production_cents": int(production or 0),
                "visits": int(visits or 0),
                "production_per_visit_cents": round(safe_ratio(production or 0, visits or 0), 2),
                "production_per_hour_cents": round(safe_ratio(production or 0, row_hours or 0), 2),
                "target_cents_per_hour": int(target or 0),
            }
            for provider_id, full_name, provider_type, target, production, visits, row_hours in rows
        ],
    )


@router.get("/dashboard", response_model=DashboardContextResponse)
def dashboard_context(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    location_id: str | None = None,
) -> DashboardContextResponse:
    anchor = db.scalar(
        select(func.max(Appointment.scheduled_start))
        .join(Procedure, Procedure.appointment_id == Appointment.id)
        .where(Appointment.tenant_id == user.tenant_id)
    )
    if anchor is None:
        anchor = db.scalar(
            select(func.max(Appointment.scheduled_start)).where(
                Appointment.tenant_id == user.tenant_id
            )
        )
    if anchor is None:
        anchor = datetime.now(UTC)
    if anchor.tzinfo is None:
        anchor = anchor.replace(tzinfo=UTC)

    day = anchor.date()
    day_start = datetime.combine(day, time.min, tzinfo=UTC)
    day_end = day_start + timedelta(days=1)
    trend_start = day_start - timedelta(days=29)
    week_start = day_start - timedelta(days=day.weekday())
    week_end = week_start + timedelta(days=5)

    production_by_day = production_series(db, user, trend_start, day_end, location_id)
    scheduled_by_day = scheduled_production_series(db, user, day_start, day_end, location_id)
    target_by_day = target_series(db, user, trend_start, day_end, location_id)
    week_production = production_series(db, user, week_start, week_end, location_id)
    week_target = target_series(db, user, week_start, week_end, location_id)

    trend = [
        DashboardTrendPoint(
            date=(trend_start + timedelta(days=offset)).date().isoformat(),
            production_cents=production_by_day.get(
                (trend_start + timedelta(days=offset)).date(), 0
            ),
            target_cents=target_by_day.get((trend_start + timedelta(days=offset)).date(), 0),
            source_query="sum(procedures.fee_cents) by posted_at date plus provider target hours",
        )
        for offset in range(30)
    ]
    week = [
        DashboardWeekDay(
            date=(week_start + timedelta(days=offset)).date().isoformat(),
            label=(week_start + timedelta(days=offset)).strftime("%a"),
            production_cents=week_production.get((week_start + timedelta(days=offset)).date(), 0),
            target_cents=week_target.get((week_start + timedelta(days=offset)).date(), 0),
            source_query="procedures and appointments grouped by weekday",
        )
        for offset in range(5)
    ]

    patients_today = int(
        db.scalar(
            select(func.count(distinct(Appointment.patient_id))).where(
                Appointment.tenant_id == user.tenant_id,
                Appointment.scheduled_start >= day_start,
                Appointment.scheduled_start < day_end,
            )
        )
        or 0
    )
    new_patients_today = int(
        db.scalar(
            select(func.count(Patient.id)).where(
                Patient.tenant_id == user.tenant_id,
                Patient.first_visit_at >= day_start,
                Patient.first_visit_at < day_end,
            )
        )
        or 0
    )
    no_shows_today = int(
        db.scalar(
            select(func.count(Appointment.id)).where(
                Appointment.tenant_id == user.tenant_id,
                Appointment.scheduled_start >= day_start,
                Appointment.scheduled_start < day_end,
                Appointment.status.in_(("no_show", "same_day_cancel")),
            )
        )
        or 0
    )

    today_key = day
    return DashboardContextResponse(
        date=day.isoformat(),
        patient_count=patients_today,
        new_patient_count=new_patients_today,
        no_show_count=no_shows_today,
        production_scheduled_cents=scheduled_by_day.get(today_key, 0),
        production_goal_cents=target_by_day.get(today_key, 0),
        trend=trend,
        schedule_gaps=schedule_gaps(db, user, day_start, day_end, location_id),
        week=week,
    )


@router.get("/{name}", response_model=KpiDatum)
def single_metric(
    name: str,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    range_key: Annotated[KpiRange, Query(alias="range")] = KpiRange.trailing_90d,
    location_id: str | None = None,
    provider_id: str | None = None,
) -> KpiDatum:
    builder = METRICS.get(name)
    if builder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="unknown KPI")
    start, end, prior_start, prior_end = period_bounds(db, user, range_key)
    return builder(db, user, start, end, prior_start, prior_end, location_id, provider_id)


def normalize_date(value: object) -> date:
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def production_series(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
) -> dict[date, int]:
    day_expr = func.date(Procedure.posted_at)
    stmt = (
        select(day_expr, func.coalesce(func.sum(Procedure.fee_cents), 0))
        .join(Provider, Procedure.provider_id == Provider.id)
        .where(
            Procedure.tenant_id == user.tenant_id,
            Procedure.posted_at >= start,
            Procedure.posted_at < end,
        )
        .group_by(day_expr)
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    return {normalize_date(day): int(total or 0) for day, total in db.execute(stmt).all()}


def target_series(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
) -> dict[date, int]:
    day_expr = func.date(Appointment.scheduled_start)
    hours = duration_hours(db)
    stmt = (
        select(
            day_expr,
            func.coalesce(func.sum(hours * Provider.hourly_target_production_cents), 0),
        )
        .join(Provider, Appointment.provider_id == Provider.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
            Appointment.status.in_(("scheduled", "confirmed", "arrived", "completed")),
        )
        .group_by(day_expr)
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    return {normalize_date(day): int(total or 0) for day, total in db.execute(stmt).all()}


def scheduled_production_series(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
) -> dict[date, int]:
    day_expr = func.date(Appointment.scheduled_start)
    stmt = (
        select(day_expr, func.coalesce(func.sum(Procedure.fee_cents), 0))
        .select_from(Appointment)
        .join(Procedure, Procedure.appointment_id == Appointment.id)
        .join(Provider, Appointment.provider_id == Provider.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
            Appointment.status.in_(("scheduled", "confirmed", "arrived", "completed")),
        )
        .group_by(day_expr)
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    return {normalize_date(day): int(total or 0) for day, total in db.execute(stmt).all()}


def schedule_gaps(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
) -> list[DashboardScheduleGap]:
    operatory_stmt = select(Operatory.id, Operatory.name).where(Operatory.tenant_id == user.tenant_id)
    if location_id is not None:
        operatory_stmt = operatory_stmt.where(Operatory.location_id == location_id)
    operatories = db.execute(operatory_stmt.order_by(Operatory.name)).all()

    appt_stmt = (
        select(
            Appointment.operatory_id,
            Appointment.scheduled_start,
            Appointment.scheduled_end,
            Provider.type,
        )
        .join(Provider, Appointment.provider_id == Provider.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
            Appointment.status.in_(("scheduled", "confirmed", "arrived", "completed")),
        )
        .order_by(Appointment.scheduled_start)
    )
    if location_id is not None:
        appt_stmt = appt_stmt.where(Provider.location_id == location_id)
    rows_by_op: dict[str, list[tuple[datetime, datetime, str]]] = {}
    for op_id, scheduled_start, scheduled_end, provider_type in db.execute(appt_stmt).all():
        rows_by_op.setdefault(op_id, []).append((scheduled_start, scheduled_end, provider_type))

    results: list[DashboardScheduleGap] = []
    business_start = datetime.combine(start.date(), time(hour=8), tzinfo=UTC)
    business_end = datetime.combine(start.date(), time(hour=17), tzinfo=UTC)
    for op_id, op_name in operatories:
        cursor = business_start
        provider_kind = "restorative"
        for appt_start, appt_end, provider_type in rows_by_op.get(op_id, []):
            if appt_start.tzinfo is None:
                appt_start = appt_start.replace(tzinfo=UTC)
            if appt_end.tzinfo is None:
                appt_end = appt_end.replace(tzinfo=UTC)
            gap_min = int((appt_start - cursor).total_seconds() // 60)
            if gap_min >= 30:
                results.extend(dashboard_gap_chunks(cursor, gap_min, op_name, provider_kind))
            cursor = max(cursor, appt_end)
            provider_kind = "hygiene" if provider_type == "hygienist" else "restorative"
        tail_gap = int((business_end - cursor).total_seconds() // 60)
        if tail_gap >= 30:
            results.extend(dashboard_gap_chunks(cursor, tail_gap, op_name, provider_kind))
        if len(results) >= 6:
            break
    return results[:6]


def dashboard_gap_chunks(
    starts: datetime, duration_min: int, operatory: str, kind: str
) -> list[DashboardScheduleGap]:
    chunks: list[DashboardScheduleGap] = []
    cursor = starts
    remaining = duration_min
    while remaining >= 30:
        chunk = 120 if remaining >= 120 else 90 if remaining >= 90 else 60 if remaining >= 60 else 30
        chunks.append(
            DashboardScheduleGap(
                starts_at=cursor.isoformat(),
                operatory=operatory,
                duration_min=chunk,
                kind=procedure_fit(kind),
                estimated_production_cents=estimated_gap_value(kind, chunk),
                source_query="bookable openings computed from appointment intervals",
            )
        )
        cursor += timedelta(minutes=chunk)
        remaining -= chunk
    return chunks


def procedure_fit(kind: str) -> str:
    return "hygiene recall" if kind == "hygiene" else "restorative visit"


def estimated_gap_value(kind: str, duration_min: int) -> int:
    hourly = 22000 if kind == "hygiene" else 65000
    return int(hourly * (duration_min / 60))


def period_bounds(
    db: Session, user: User, range_key: KpiRange
) -> tuple[datetime, datetime, datetime, datetime]:
    anchor = db.scalar(
        select(func.max(Appointment.scheduled_start)).where(Appointment.tenant_id == user.tenant_id)
    )
    if anchor is None:
        anchor = datetime.now(UTC)
    if anchor.tzinfo is None:
        anchor = anchor.replace(tzinfo=UTC)
    end = anchor + timedelta(seconds=1)
    if range_key == KpiRange.ytd:
        start = datetime(anchor.year, 1, 1, tzinfo=UTC)
        prior_start = datetime(anchor.year - 1, 1, 1, tzinfo=UTC)
        prior_end = prior_start + (end - start)
    elif range_key == KpiRange.qtd:
        quarter_month = ((anchor.month - 1) // 3) * 3 + 1
        start = datetime(anchor.year, quarter_month, 1, tzinfo=UTC)
        prior_end = start
        prior_start = prior_end - (end - start)
    elif range_key == KpiRange.mtd:
        start = datetime(anchor.year, anchor.month, 1, tzinfo=UTC)
        prior_end = start
        prior_start = prior_end - (end - start)
    else:
        start = end - timedelta(days=90)
        prior_end = start
        prior_start = prior_end - timedelta(days=90)
    return start, end, prior_start, prior_end


def datum(
    *,
    value: KpiValue,
    target: str,
    current: float | None,
    prior: float | None,
    last_updated: datetime | None,
    source_query: str,
) -> KpiDatum:
    return KpiDatum(
        value=value,
        target=target,
        delta_vs_prior_period=delta(current, prior),
        last_updated=iso(last_updated),
        source_query=source_query,
    )


def delta(current: float | None, prior: float | None) -> float | None:
    if current is None or prior in (None, 0):
        return None
    return round((current - prior) / abs(prior), 4)


def iso(value: datetime | None) -> str:
    if value is None:
        value = datetime(2026, 5, 17, tzinfo=UTC)
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.isoformat()


def procedure_amount(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
    provider_type: str | None = None,
) -> int:
    stmt = (
        select(func.coalesce(func.sum(Procedure.fee_cents), 0))
        .join(Provider, Procedure.provider_id == Provider.id)
        .where(
            Procedure.tenant_id == user.tenant_id,
            Procedure.posted_at >= start,
            Procedure.posted_at < end,
        )
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    if provider_id is not None:
        stmt = stmt.where(Provider.id == provider_id)
    if provider_type is not None:
        stmt = stmt.where(Provider.type == provider_type)
    return int(db.scalar(stmt) or 0)


def ledger_amount(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    kind: str,
    location_id: str | None = None,
    provider_id: str | None = None,
) -> int:
    stmt = select(func.coalesce(func.sum(LedgerEntry.amount_cents), 0)).where(
        LedgerEntry.tenant_id == user.tenant_id,
        LedgerEntry.posted_at >= start,
        LedgerEntry.posted_at < end,
        LedgerEntry.type == kind,
    )
    if location_id is not None or provider_id is not None:
        reference_matches = (LedgerEntry.reference_type == "procedure") & (
            LedgerEntry.reference_id == Procedure.id
        )
        stmt = stmt.join(
            Procedure,
            reference_matches,
        ).join(Provider, Procedure.provider_id == Provider.id)
        if location_id is not None:
            stmt = stmt.where(Provider.location_id == location_id)
        if provider_id is not None:
            stmt = stmt.where(Provider.id == provider_id)
    return int(db.scalar(stmt) or 0)


def latest_for_tenant(db: Session, user: User) -> datetime | None:
    values = [
        db.scalar(
            select(func.max(Procedure.posted_at)).where(Procedure.tenant_id == user.tenant_id)
        ),
        db.scalar(
            select(func.max(LedgerEntry.posted_at)).where(LedgerEntry.tenant_id == user.tenant_id)
        ),
        db.scalar(select(func.max(Claim.submitted_at)).where(Claim.tenant_id == user.tenant_id)),
        db.scalar(
            select(func.max(Appointment.scheduled_start)).where(
                Appointment.tenant_id == user.tenant_id
            )
        ),
    ]
    return max((value for value in values if value is not None), default=None)


def net_production(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> int:
    production = procedure_amount(db, user, start, end, location_id, provider_id)
    writeoffs = ledger_amount(db, user, start, end, "writeoff", location_id, provider_id)
    return production - writeoffs


@metric("production_net")
def production_net(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = net_production(db, user, start, end, location_id, provider_id)
    prior = net_production(db, user, prior_start, prior_end, location_id, provider_id)
    return datum(
        value=current,
        target="10-15% YoY growth",
        current=float(current),
        prior=float(prior),
        last_updated=latest_for_tenant(db, user),
        source_query="sum(procedures.fee_cents) minus ledger writeoff rows in period",
    )


@metric("collection_rate")
def collection_rate(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current_net = net_production(db, user, start, end, location_id, provider_id)
    prior_net = net_production(db, user, prior_start, prior_end, location_id, provider_id)
    current = safe_ratio(
        ledger_amount(db, user, start, end, "payment", location_id, provider_id), current_net
    )
    prior = safe_ratio(
        ledger_amount(db, user, prior_start, prior_end, "payment", location_id, provider_id),
        prior_net,
    )
    return datum(
        value=round(current, 4),
        target="98-103%",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="sum(ledger payment rows) divided by net production",
    )


@metric("overhead_percent")
def overhead_percent(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = safe_ratio(
        ledger_amount(db, user, start, end, "expense", location_id, provider_id),
        ledger_amount(db, user, start, end, "payment", location_id, provider_id),
    )
    prior = safe_ratio(
        ledger_amount(db, user, prior_start, prior_end, "expense", location_id, provider_id),
        ledger_amount(db, user, prior_start, prior_end, "payment", location_id, provider_id),
    )
    return datum(
        value=round(current, 4),
        target="<=63%",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="sum(ledger expense rows) divided by sum(ledger payment rows)",
    )


@metric("case_acceptance")
def case_acceptance(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = treatment_plan_ratio(db, user, start, end, location_id, provider_id)
    prior = treatment_plan_ratio(db, user, prior_start, prior_end, location_id, provider_id)
    return datum(
        value=round(current, 4),
        target="75-80%",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="accepted treatment plans divided by presented treatment plans",
    )


def treatment_plan_ratio(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> float:
    stmt = select(
        func.count(TreatmentPlan.id),
        func.coalesce(
            func.sum(case((TreatmentPlan.status == "accepted", 1), else_=0)),
            0,
        ),
    ).join(Provider, TreatmentPlan.provider_id == Provider.id)
    stmt = stmt.where(
        TreatmentPlan.tenant_id == user.tenant_id,
        TreatmentPlan.presented_at >= start,
        TreatmentPlan.presented_at < end,
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    if provider_id is not None:
        stmt = stmt.where(Provider.id == provider_id)
    total, accepted = db.execute(stmt).one()
    return safe_ratio(int(accepted or 0), int(total or 0))


@metric("new_patients")
def new_patients(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = patient_count(db, user, start, end)
    prior = patient_count(db, user, prior_start, prior_end)
    return datum(
        value=current,
        target="+10-15% YoY",
        current=float(current),
        prior=float(prior),
        last_updated=latest_for_tenant(db, user),
        source_query="count(patients.id) by first_visit_at in period",
    )


def patient_count(db: Session, user: User, start: datetime, end: datetime) -> int:
    return int(
        db.scalar(
            select(func.count(Patient.id)).where(
                Patient.tenant_id == user.tenant_id,
                Patient.first_visit_at >= start,
                Patient.first_visit_at < end,
            )
        )
        or 0
    )


@metric("production_per_hour_provider")
def production_per_hour_provider(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = safe_ratio(
        procedure_amount(db, user, start, end, location_id, provider_id),
        appointment_hours(db, user, start, end, location_id, provider_id),
    )
    prior = safe_ratio(
        procedure_amount(db, user, prior_start, prior_end, location_id, provider_id),
        appointment_hours(db, user, prior_start, prior_end, location_id, provider_id),
    )
    return datum(
        value=round(current, 2),
        target="$350-$700+ per hour",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="sum(procedure fees) divided by completed appointment chair hours",
    )


@metric("production_per_visit_provider")
def production_per_visit_provider(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = safe_ratio(
        procedure_amount(db, user, start, end, location_id, provider_id),
        appointment_count(db, user, start, end, location_id, provider_id, status_value="completed"),
    )
    prior = safe_ratio(
        procedure_amount(db, user, prior_start, prior_end, location_id, provider_id),
        appointment_count(
            db, user, prior_start, prior_end, location_id, provider_id, status_value="completed"
        ),
    )
    return datum(
        value=round(current, 2),
        target="provider-specific",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="sum(procedure fees) divided by completed visit count",
    )


@metric("hygiene_reappointment_rate")
def hygiene_reappointment_rate(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = recall_ratio(db, user, start, end)
    prior = recall_ratio(db, user, prior_start, prior_end)
    return datum(
        value=round(current, 4),
        target=">=85%",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="scheduled recall targets divided by total hygiene recall targets",
    )


def recall_ratio(db: Session, user: User, start: datetime, end: datetime) -> float:
    stmt = select(
        func.count(RecallTarget.id),
        func.coalesce(func.sum(case((RecallTarget.status == "scheduled", 1), else_=0)), 0),
    ).where(
        RecallTarget.tenant_id == user.tenant_id,
        RecallTarget.due_at >= start,
        RecallTarget.due_at < end,
    )
    total, scheduled = db.execute(stmt).one()
    return safe_ratio(int(scheduled or 0), int(total or 0))


@metric("schedule_utilization")
def schedule_utilization(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = utilization(db, user, start, end, location_id, provider_id)
    prior = utilization(db, user, prior_start, prior_end, location_id, provider_id)
    return datum(
        value=round(current, 4),
        target=">=80%",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="booked appointment hours divided by operatory business-hour capacity",
    )


@metric("no_show_same_day_cancel_rate")
def no_show_same_day_cancel_rate(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = broken_rate(db, user, start, end, location_id, provider_id)
    prior = broken_rate(db, user, prior_start, prior_end, location_id, provider_id)
    return datum(
        value=round(current, 4),
        target="<=5%",
        current=current,
        prior=prior,
        last_updated=latest_for_tenant(db, user),
        source_query="no_show plus same_day_cancel appointments divided by scheduled appointments",
    )


@metric("doctor_hygiene_split")
def doctor_hygiene_split(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    doctor = procedure_amount(db, user, start, end, location_id, provider_id, "dentist")
    hygiene = procedure_amount(db, user, start, end, location_id, provider_id, "hygienist")
    total = doctor + hygiene
    prior_doctor = procedure_amount(
        db, user, prior_start, prior_end, location_id, provider_id, "dentist"
    )
    prior_hygiene = procedure_amount(
        db, user, prior_start, prior_end, location_id, provider_id, "hygienist"
    )
    return datum(
        value={
            "doctor": round(safe_ratio(doctor, total), 4),
            "hygiene": round(safe_ratio(hygiene, total), 4),
        },
        target="75:25",
        current=safe_ratio(doctor, total),
        prior=safe_ratio(prior_doctor, prior_doctor + prior_hygiene),
        last_updated=latest_for_tenant(db, user),
        source_query="procedure production grouped by provider.type",
    )


@metric("ar_aging")
def ar_aging(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    buckets = receivable_buckets(db, user, location_id, provider_id)
    total = sum(buckets.values())
    percentages = {name: round(safe_ratio(amount, total), 4) for name, amount in buckets.items()}
    return datum(
        value=percentages,
        target="0-30:55%, 31-60:22%, 61-90:12%, 90+:11%",
        current=percentages["90+"],
        prior=None,
        last_updated=latest_for_tenant(db, user),
        source_query="open claims outstanding amount grouped by submitted_at age bucket",
    )


@metric("open_claims_aging")
def open_claims_aging(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    buckets = receivable_buckets(db, user, location_id, provider_id)
    return datum(
        value=buckets,
        target="rebill at 30/45/60 days",
        current=float(sum(buckets.values())),
        prior=None,
        last_updated=latest_for_tenant(db, user),
        source_query="sum(claims.total_billed_cents - claims.total_paid_cents) by age bucket",
    )


@metric("active_patient_count")
def active_patient_count(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    prior_start: datetime,
    prior_end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> KpiDatum:
    current = active_patients(db, user, end, location_id, provider_id)
    prior = active_patients(db, user, prior_end, location_id, provider_id)
    return datum(
        value=current,
        target="grow",
        current=float(current),
        prior=float(prior),
        last_updated=latest_for_tenant(db, user),
        source_query="count distinct patients with completed visit in trailing 18 months",
    )


def duration_hours(db: Session):
    if db.get_bind().dialect.name == "sqlite":
        return (
            func.julianday(Appointment.scheduled_end)
            - func.julianday(Appointment.scheduled_start)
        ) * 24
    return func.extract("epoch", Appointment.scheduled_end - Appointment.scheduled_start) / 3600


def appointment_hours(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
    booked_only: bool = False,
) -> float:
    stmt = (
        select(func.coalesce(func.sum(duration_hours(db)), 0.0))
        .join(Provider, Appointment.provider_id == Provider.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
        )
    )
    if booked_only:
        stmt = stmt.where(
            Appointment.status.in_(("scheduled", "confirmed", "arrived", "completed"))
        )
    else:
        stmt = stmt.where(Appointment.status == "completed")
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    if provider_id is not None:
        stmt = stmt.where(Provider.id == provider_id)
    return float(db.scalar(stmt) or 0.0)


def appointment_count(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
    status_value: str | None = None,
) -> int:
    stmt = (
        select(func.count(Appointment.id))
        .join(Provider, Appointment.provider_id == Provider.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
        )
    )
    if status_value is not None:
        stmt = stmt.where(Appointment.status == status_value)
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    if provider_id is not None:
        stmt = stmt.where(Provider.id == provider_id)
    return int(db.scalar(stmt) or 0)


def utilization(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> float:
    booked = appointment_hours(db, user, start, end, location_id, provider_id, booked_only=True)
    operatory_stmt = select(func.count(Operatory.id)).where(Operatory.tenant_id == user.tenant_id)
    if location_id is not None:
        operatory_stmt = operatory_stmt.where(Operatory.location_id == location_id)
    operatories = int(db.scalar(operatory_stmt) or 0)
    if provider_id is not None:
        operatories = min(operatories, 1)
    return safe_ratio(booked, operatories * business_days(start, end) * 8)


def broken_rate(
    db: Session,
    user: User,
    start: datetime,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> float:
    total = appointment_count(db, user, start, end, location_id, provider_id)
    stmt = (
        select(func.count(Appointment.id))
        .join(Provider, Appointment.provider_id == Provider.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
            Appointment.status.in_(("no_show", "same_day_cancel")),
        )
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    if provider_id is not None:
        stmt = stmt.where(Provider.id == provider_id)
    broken = int(db.scalar(stmt) or 0)
    return safe_ratio(broken, total)


def receivable_buckets(
    db: Session,
    user: User,
    location_id: str | None,
    provider_id: str | None,
) -> dict[str, int]:
    age_days = age_days_expr(db)
    bucket = case(
        (age_days <= 30, "0-30"),
        (age_days <= 60, "31-60"),
        (age_days <= 90, "61-90"),
        else_="90+",
    )
    outstanding = Claim.total_billed_cents - Claim.total_paid_cents
    stmt = (
        select(bucket.label("bucket"), func.coalesce(func.sum(outstanding), 0))
        .select_from(Claim)
        .join(ClaimProcedure, ClaimProcedure.claim_id == Claim.id)
        .join(Procedure, ClaimProcedure.procedure_id == Procedure.id)
        .join(Provider, Procedure.provider_id == Provider.id)
        .where(
            Claim.tenant_id == user.tenant_id,
            Claim.status.not_in(("paid", "closed")),
            outstanding > 0,
        )
        .group_by(bucket)
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    if provider_id is not None:
        stmt = stmt.where(Provider.id == provider_id)
    rows = db.execute(stmt).all()
    values = {"0-30": 0, "31-60": 0, "61-90": 0, "90+": 0}
    for name, amount in rows:
        values[str(name)] = int(amount or 0)
    return values


def age_days_expr(db: Session):
    if db.get_bind().dialect.name == "sqlite":
        return func.julianday("2026-05-17 09:00:00") - func.julianday(Claim.submitted_at)
    return func.extract("day", datetime(2026, 5, 17, tzinfo=UTC) - Claim.submitted_at)


def active_patients(
    db: Session,
    user: User,
    end: datetime,
    location_id: str | None,
    provider_id: str | None,
) -> int:
    start = end - timedelta(days=548)
    stmt = (
        select(func.count(distinct(Appointment.patient_id)))
        .join(Provider, Appointment.provider_id == Provider.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.status == "completed",
            Appointment.scheduled_start >= start,
            Appointment.scheduled_start < end,
        )
    )
    if location_id is not None:
        stmt = stmt.where(Provider.location_id == location_id)
    if provider_id is not None:
        stmt = stmt.where(Provider.id == provider_id)
    return int(db.scalar(stmt) or 0)


def business_days(start: datetime, end: datetime) -> int:
    days = 0
    cursor = start.date()
    end_date = end.date()
    while cursor < end_date:
        if cursor.weekday() < 5:
            days += 1
        cursor += timedelta(days=1)
    return max(days, 1)


def safe_ratio(numerator: int | float, denominator: int | float) -> float:
    if denominator == 0:
        return 0.0
    return float(numerator) / float(denominator)
