from __future__ import annotations

from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import (
    Appointment,
    Claim,
    ClaimProcedure,
    InsuranceCarrier,
    InsurancePlan,
    Operatory,
    Patient,
    Procedure,
    Provider,
    RecallTarget,
    TreatmentPlan,
    TreatmentPlanProcedure,
    User,
)
from denta_api.schemas import (
    ClaimWorkbenchResponse,
    ClaimWorkbenchRow,
    PatientWorkbenchResponse,
    PatientWorkbenchRow,
    RecallScoreFactor,
    RecallWorkbenchResponse,
    RecallWorkbenchRow,
    ScheduleAppointmentRow,
    ScheduleGapRow,
    ScheduleWorkbenchResponse,
    WorkbenchOperatory,
    WorkbenchProvider,
)

router = APIRouter(prefix="/api/workbench", tags=["workbench"])


@router.get("/schedule", response_model=ScheduleWorkbenchResponse)
def schedule_workbench(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    selected_date: Annotated[date | None, Query(alias="date")] = None,
) -> ScheduleWorkbenchResponse:
    day = selected_date or anchor_day(db, user)
    day_start = datetime.combine(day, time.min, tzinfo=UTC)
    day_end = day_start + timedelta(days=1)

    operatories = (
        db.execute(
            select(Operatory).where(Operatory.tenant_id == user.tenant_id).order_by(Operatory.name)
        )
        .scalars()
        .all()
    )
    providers = (
        db.execute(
            select(Provider)
            .where(Provider.tenant_id == user.tenant_id)
            .order_by(Provider.type, Provider.full_name)
        )
        .scalars()
        .all()
    )
    rows = db.execute(
        select(Appointment, Patient, Provider, Operatory)
        .join(Patient, Appointment.patient_id == Patient.id)
        .join(Provider, Appointment.provider_id == Provider.id)
        .join(Operatory, Appointment.operatory_id == Operatory.id)
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.scheduled_start >= day_start,
            Appointment.scheduled_start < day_end,
        )
        .order_by(Appointment.scheduled_start, Operatory.name)
    ).all()
    appointment_ids = [appointment.id for appointment, _, _, _ in rows]
    procedures_by_appointment: dict[str, list[Procedure]] = defaultdict(list)
    if appointment_ids:
        proc_rows = (
            db.execute(
                select(Procedure).where(
                    Procedure.tenant_id == user.tenant_id,
                    Procedure.appointment_id.in_(appointment_ids),
                )
            )
            .scalars()
            .all()
        )
        for procedure in proc_rows:
            procedures_by_appointment[procedure.appointment_id].append(procedure)

    appointments = [
        ScheduleAppointmentRow(
            id=appointment.id,
            patient_id=patient.id,
            patient_name=f"{patient.last_name}, {patient.first_name}",
            provider_id=provider.id,
            provider_name=provider.full_name,
            provider_type=provider.type,
            operatory_id=operatory.id,
            operatory=operatory.name,
            starts_at=as_utc(appointment.scheduled_start).isoformat(),
            ends_at=as_utc(appointment.scheduled_end).isoformat(),
            status=appointment.status,
            cdt_codes=[
                procedure.cdt_code for procedure in procedures_by_appointment[appointment.id]
            ],
            production_cents=sum(
                procedure.fee_cents for procedure in procedures_by_appointment[appointment.id]
            ),
            source_query="appointments joined to patients, providers, operatories, and procedures",
        )
        for appointment, patient, provider, operatory in rows
    ]
    return ScheduleWorkbenchResponse(
        date=day.isoformat(),
        operatories=[
            WorkbenchOperatory(id=operatory.id, name=operatory.name) for operatory in operatories
        ],
        providers=[
            WorkbenchProvider(id=provider.id, name=provider.full_name, type=provider.type)
            for provider in providers
        ],
        appointments=appointments,
        gaps=gap_rows(operatories, appointments, day),
        source_query="tenant-scoped appointments, procedures, patients, providers, and operatories",
    )


@router.get("/patients", response_model=PatientWorkbenchResponse)
def patients_workbench(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    search: str | None = None,
) -> PatientWorkbenchResponse:
    stmt = select(Patient).where(Patient.tenant_id == user.tenant_id)
    if search:
        term = f"%{search.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Patient.first_name).like(term),
                func.lower(Patient.last_name).like(term),
                func.lower(Patient.phone).like(term),
                func.lower(Patient.email).like(term),
            )
        )
    patients = (
        db.execute(stmt.order_by(Patient.last_name, Patient.first_name).limit(80)).scalars().all()
    )
    patient_ids = [patient.id for patient in patients]
    appointment_rows = (
        db.execute(
            select(Appointment, Provider)
            .join(Provider, Appointment.provider_id == Provider.id)
            .where(Appointment.tenant_id == user.tenant_id, Appointment.patient_id.in_(patient_ids))
            .order_by(Appointment.scheduled_start.desc())
        ).all()
        if patient_ids
        else []
    )
    recall_rows = (
        db.execute(
            select(RecallTarget).where(
                RecallTarget.tenant_id == user.tenant_id,
                RecallTarget.patient_id.in_(patient_ids),
            )
        )
        .scalars()
        .all()
        if patient_ids
        else []
    )
    plan_rows = db.execute(
        select(InsurancePlan.id, InsuranceCarrier.name)
        .join(InsuranceCarrier, InsurancePlan.carrier_id == InsuranceCarrier.id)
        .where(InsurancePlan.tenant_id == user.tenant_id)
    ).all()
    carriers = {plan_id: name for plan_id, name in plan_rows}
    last_visit: dict[str, tuple[Appointment, Provider]] = {}
    next_visit: dict[str, tuple[Appointment, Provider]] = {}
    now = datetime.now(UTC)
    for appointment, provider in appointment_rows:
        starts = as_utc(appointment.scheduled_start)
        if starts <= now and appointment.patient_id not in last_visit:
            last_visit[appointment.patient_id] = (appointment, provider)
        if starts > now:
            current = next_visit.get(appointment.patient_id)
            if current is None or starts < as_utc(current[0].scheduled_start):
                next_visit[appointment.patient_id] = (appointment, provider)
    recalls = {recall.patient_id: recall.status for recall in recall_rows}
    return PatientWorkbenchResponse(
        patients=[
            PatientWorkbenchRow(
                id=patient.id,
                patient_name=f"{patient.last_name}, {patient.first_name}",
                age=patient_age(patient.dob),
                last_visit=last_visit.get(patient.id, (None, None))[0]
                .scheduled_start.date()
                .isoformat()
                if patient.id in last_visit
                else None,
                next_appointment=next_visit.get(patient.id, (None, None))[0]
                .scheduled_start.date()
                .isoformat()
                if patient.id in next_visit
                else None,
                provider=(last_visit.get(patient.id) or next_visit.get(patient.id) or (None, None))[
                    1
                ].full_name
                if (last_visit.get(patient.id) or next_visit.get(patient.id))
                else None,
                insurance=carriers.get(patient.primary_insurance_id),
                recall_status=recalls.get(patient.id, "none"),
                source_query=(
                    "patients joined to appointments, providers, insurance plans, "
                    "carriers, and recalls"
                ),
            )
            for patient in patients
        ],
        source_query="tenant-scoped patient index with appointment, recall, and insurance context",
    )


@router.get("/recall", response_model=RecallWorkbenchResponse)
def recall_workbench(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    horizon: Annotated[str, Query(pattern="^(due|next_30|treatment)$")] = "due",
) -> RecallWorkbenchResponse:
    today = datetime.now(UTC)
    stmt = (
        select(RecallTarget, Patient, InsuranceCarrier.name)
        .join(Patient, RecallTarget.patient_id == Patient.id)
        .outerjoin(InsurancePlan, Patient.primary_insurance_id == InsurancePlan.id)
        .outerjoin(InsuranceCarrier, InsurancePlan.carrier_id == InsuranceCarrier.id)
        .where(RecallTarget.tenant_id == user.tenant_id)
    )
    if horizon == "due":
        stmt = stmt.where(RecallTarget.status == "due", RecallTarget.due_at <= today)
    elif horizon == "next_30":
        stmt = stmt.where(
            RecallTarget.status == "due",
            RecallTarget.due_at <= today + timedelta(days=30),
        )
    else:
        stmt = stmt.where(RecallTarget.status == "due")
    rows = db.execute(stmt.order_by(RecallTarget.due_at).limit(120)).all()
    patient_ids = [patient.id for _, patient, _ in rows]
    last_visit_by_patient = last_visit_map(db, user, patient_ids)
    value_by_patient = unscheduled_value_map(db, user, patient_ids)
    scored = [
        recall_row(
            carrier=carrier,
            last_visit=last_visit_by_patient.get(patient.id),
            patient=patient,
            recall=recall,
            today=today,
            value_cents=value_by_patient.get(patient.id, 0),
        )
        for recall, patient, carrier in rows
    ]
    return RecallWorkbenchResponse(
        recalls=sorted(scored, key=lambda item: item.score, reverse=True),
        source_query=(
            "recall targets joined to patients, insurance carriers, treatment plans, "
            "treatment plan procedures, and appointment history"
        ),
    )


@router.get("/claims", response_model=ClaimWorkbenchResponse)
def claims_workbench(
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    status: str | None = None,
    search: str | None = None,
) -> ClaimWorkbenchResponse:
    stmt = (
        select(Claim, Patient, InsuranceCarrier.name)
        .join(Patient, Claim.patient_id == Patient.id)
        .outerjoin(InsurancePlan, Claim.plan_id == InsurancePlan.id)
        .outerjoin(InsuranceCarrier, InsurancePlan.carrier_id == InsuranceCarrier.id)
        .where(Claim.tenant_id == user.tenant_id)
    )
    if status and status != "all":
        stmt = stmt.where(Claim.status == status)
    if search:
        term = f"%{search.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Patient.first_name).like(term),
                func.lower(Patient.last_name).like(term),
                func.lower(InsuranceCarrier.name).like(term),
            )
        )
    actionable_first = case(
        (Claim.status.in_(["ready", "submitted", "denied", "appealed"]), 0),
        else_=1,
    )
    rows = db.execute(stmt.order_by(actionable_first, Claim.submitted_at.asc()).limit(120)).all()
    claim_ids = [claim.id for claim, _, _ in rows]
    claim_procs = (
        db.execute(
            select(ClaimProcedure, Procedure, Provider)
            .join(Procedure, ClaimProcedure.procedure_id == Procedure.id)
            .join(Provider, Procedure.provider_id == Provider.id)
            .where(
                ClaimProcedure.tenant_id == user.tenant_id, ClaimProcedure.claim_id.in_(claim_ids)
            )
        ).all()
        if claim_ids
        else []
    )
    provider_by_claim: dict[str, Provider] = {}
    line_count_by_claim: dict[str, int] = defaultdict(int)
    for claim_proc, _, provider in claim_procs:
        line_count_by_claim[claim_proc.claim_id] += 1
        provider_by_claim.setdefault(claim_proc.claim_id, provider)
    now = datetime.now(UTC)
    return ClaimWorkbenchResponse(
        claims=[
            ClaimWorkbenchRow(
                id=claim.id,
                claim_number=claim.id.split("-")[0],
                patient_name=f"{patient.last_name}, {patient.first_name}",
                provider=provider_by_claim.get(claim.id).full_name
                if provider_by_claim.get(claim.id)
                else None,
                carrier=carrier,
                amount_cents=claim.total_billed_cents,
                paid_cents=claim.total_paid_cents,
                status=claim.status,
                age_days=(now - as_utc(claim.submitted_at)).days if claim.submitted_at else None,
                line_count=line_count_by_claim.get(claim.id, 0),
                source_query=(
                    "claims joined to patients, claim procedures, procedures, "
                    "providers, plans, and carriers"
                ),
            )
            for claim, patient, carrier in rows
        ],
        source_query="tenant-scoped claims queue with carrier, provider, line, and aging context",
    )


def last_visit_map(db: Session, user: User, patient_ids: list[str]) -> dict[str, datetime]:
    if not patient_ids:
        return {}
    rows = db.execute(
        select(Appointment.patient_id, func.max(Appointment.scheduled_start))
        .where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.patient_id.in_(patient_ids),
            Appointment.scheduled_start <= datetime.now(UTC),
            Appointment.status.in_(["scheduled", "confirmed", "arrived", "completed"]),
        )
        .group_by(Appointment.patient_id)
    ).all()
    return {patient_id: as_utc(value) for patient_id, value in rows if value is not None}


def unscheduled_value_map(db: Session, user: User, patient_ids: list[str]) -> dict[str, int]:
    if not patient_ids:
        return {}
    rows = db.execute(
        select(
            TreatmentPlan.patient_id,
            func.coalesce(func.sum(TreatmentPlanProcedure.fee_cents), 0),
        )
        .join(
            TreatmentPlanProcedure,
            TreatmentPlanProcedure.treatment_plan_id == TreatmentPlan.id,
        )
        .where(
            TreatmentPlan.tenant_id == user.tenant_id,
            TreatmentPlan.patient_id.in_(patient_ids),
            TreatmentPlan.status.in_(["presented", "accepted"]),
            TreatmentPlanProcedure.tenant_id == user.tenant_id,
            TreatmentPlanProcedure.status.in_(["presented", "accepted"]),
        )
        .group_by(TreatmentPlan.patient_id)
    ).all()
    return {patient_id: int(value or 0) for patient_id, value in rows}


def recall_row(
    *,
    carrier: str | None,
    last_visit: datetime | None,
    patient: Patient,
    recall: RecallTarget,
    today: datetime,
    value_cents: int,
) -> RecallWorkbenchRow:
    due_at = as_utc(recall.due_at)
    overdue_days = max((today.date() - due_at.date()).days, 0)
    last_touch_days = max((today.date() - as_utc(recall.updated_at).date()).days, 0)
    value_lift = min(value_cents / 500000, 0.18)
    overdue_lift = min(overdue_days / 240, 0.2)
    insurance_lift = 0.08 if carrier else 0
    recency_lift = 0.06 if last_touch_days <= 30 else 0.02
    score = round(min(0.94, 0.52 + overdue_lift + value_lift + insurance_lift + recency_lift), 2)
    confidence = "high" if score >= 0.78 else "medium" if score >= 0.68 else "watch"
    return RecallWorkbenchRow(
        confidence=confidence,
        due_at=due_at.isoformat(),
        factors=[
            RecallScoreFactor(
                label="Recall due",
                source="recall_targets.due_at",
                value=f"{overdue_days} days overdue",
            ),
            RecallScoreFactor(
                label="Unscheduled value",
                source="treatment_plan_procedures.fee_cents",
                value=f"${value_cents / 100:,.0f}",
            ),
            RecallScoreFactor(
                label="Insurance",
                source="patients.primary_insurance_id",
                value=carrier or "self-pay or not recorded",
            ),
            RecallScoreFactor(
                label="Last touch",
                source="recall_targets.updated_at",
                value=f"{last_touch_days} days ago",
            ),
        ],
        id=recall.id,
        insurance=carrier,
        last_touch_days=last_touch_days,
        last_visit=last_visit.date().isoformat() if last_visit else None,
        patient_id=patient.id,
        patient_name=f"{patient.last_name}, {patient.first_name}",
        score=score,
        source_query=(
            "recall target scored from due date, treatment plan value, insurance, "
            "appointment history, and recall update timestamp"
        ),
        status=recall.status,
        value_cents=value_cents,
    )


def anchor_day(db: Session, user: User) -> date:
    value = db.scalar(
        select(func.max(Appointment.scheduled_start))
        .join(Procedure, Procedure.appointment_id == Appointment.id)
        .where(Appointment.tenant_id == user.tenant_id)
    )
    if value is None:
        value = db.scalar(
            select(func.max(Appointment.scheduled_start)).where(
                Appointment.tenant_id == user.tenant_id
            )
        )
    return as_utc(value).date() if value is not None else datetime.now(UTC).date()


def gap_rows(
    operatories: list[Operatory],
    appointments: list[ScheduleAppointmentRow],
    day: date,
) -> list[ScheduleGapRow]:
    by_op: dict[str, list[ScheduleAppointmentRow]] = defaultdict(list)
    for appointment in appointments:
        by_op[appointment.operatory_id].append(appointment)
    business_start = datetime.combine(day, time(hour=8), tzinfo=UTC)
    business_end = datetime.combine(day, time(hour=17), tzinfo=UTC)
    gaps: list[ScheduleGapRow] = []
    for operatory in operatories:
        cursor = business_start
        kind = "restorative"
        for appointment in sorted(by_op.get(operatory.id, []), key=lambda item: item.starts_at):
            starts = datetime.fromisoformat(appointment.starts_at)
            ends = datetime.fromisoformat(appointment.ends_at)
            duration = int((starts - cursor).total_seconds() // 60)
            if duration >= 30:
                gaps.append(make_gap(operatory, cursor, starts, duration, kind))
            cursor = max(cursor, ends)
            kind = "hygiene" if appointment.provider_type == "hygienist" else "restorative"
        tail = int((business_end - cursor).total_seconds() // 60)
        if tail >= 30:
            gaps.append(make_gap(operatory, cursor, business_end, tail, kind))
    return gaps


def make_gap(
    operatory: Operatory, starts: datetime, ends: datetime, duration_min: int, kind: str
) -> ScheduleGapRow:
    return ScheduleGapRow(
        id=f"{operatory.id}:{starts.isoformat()}",
        operatory_id=operatory.id,
        operatory=operatory.name,
        starts_at=starts.isoformat(),
        ends_at=ends.isoformat(),
        duration_min=duration_min,
        kind=kind,
        source_query="appointment intervals minus operatory business hours",
    )


def as_utc(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


def patient_age(dob: object | None) -> int | None:
    if dob is None:
        return None
    today = datetime.now(UTC).date()
    born = dob if isinstance(dob, date) else date.fromisoformat(str(dob)[:10])
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))
