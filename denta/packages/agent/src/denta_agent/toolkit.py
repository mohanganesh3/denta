from __future__ import annotations

from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import case, distinct, func, select
from sqlalchemy.orm import Session

from denta_agent.entity_extractor import ExtractedEntities
from denta_agent.time_parser import DEMO_ANCHOR, TimeWindow, extract_time_window

try:
    from denta_api.models import (
        Appointment,
        Claim,
        ClaimProcedure,
        InsuranceCarrier,
        InsurancePlan,
        LedgerEntry,
        Operatory,
        Patient,
        Procedure,
        Provider,
        RecallTarget,
        TreatmentPlan,
        TreatmentPlanProcedure,
    )
except ImportError:  # pragma: no cover - package import without API workspace.
    Appointment = Claim = ClaimProcedure = InsuranceCarrier = InsurancePlan = LedgerEntry = None  # type: ignore[assignment]
    Operatory = Patient = Procedure = Provider = RecallTarget = TreatmentPlan = TreatmentPlanProcedure = None  # type: ignore[assignment]


class ToolCitation(BaseModel):
    model_config = ConfigDict(frozen=True)

    table: str
    pk: str
    label: str


class ToolResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    citations: list[ToolCitation] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    source_query: str
    tool: str


class HITLRequestPreview(BaseModel):
    model_config = ConfigDict(frozen=True)

    action: str
    after: dict[str, Any]
    before: dict[str, Any]
    citations: list[ToolCitation] = Field(default_factory=list)
    resource_id: str
    resource_type: str
    tool_trace: list[str]


class DentalToolkit:
    """Typed database tools used by local agent mode.

    These methods query the actual tenant database. They do not return authored demo numbers.
    Write methods return HITL previews only; execution remains in the API interrupt/resume path.
    """

    def __init__(self, db: Session, *, tenant_id: str) -> None:
        self.db = db
        self.tenant_id = tenant_id

    def kpi_query(self, metric: str, window: TimeWindow) -> ToolResult:
        if metric in {"net_production", "production_period", "production_today"}:
            start, end = self.bounds_for(window)
            production = self.production_cents(start, end)
            appointments = self.appointment_count(start, end)
            return ToolResult(
                citations=[ToolCitation(table="procedures", pk=f"{start.date()}:{end.date()}", label=window.label)],
                rows=[{"appointment_count": appointments, "production_cents": production, "window": window.window}],
                source_query="procedures joined to appointments in reporting window",
                tool="kpi_query",
            )
        if metric == "collection_rate":
            start, end = self.bounds_for(window)
            production = self.net_production_cents(start, end)
            payments = self.ledger_cents("payment", start, end)
            rate = round(payments / production, 4) if production else 0.0
            return ToolResult(
                citations=[ToolCitation(table="ledger_entries", pk=f"{start.date()}:{end.date()}", label="payments/net production")],
                rows=[{"collection_rate": rate, "payments_cents": payments, "production_cents": production}],
                source_query="ledger payment rows divided by net production",
                tool="kpi_query",
            )
        if metric == "overhead_percent":
            start, end = self.bounds_for(window)
            expenses = self.ledger_cents("expense", start, end)
            payments = self.ledger_cents("payment", start, end)
            overhead = round(expenses / payments, 4) if payments else 0.0
            return ToolResult(
                citations=[ToolCitation(table="ledger_entries", pk=f"{start.date()}:{end.date()}", label="expense/payment rows")],
                rows=[{"expense_cents": expenses, "overhead_percent": overhead, "payments_cents": payments}],
                source_query="ledger expense rows divided by payment rows",
                tool="kpi_query",
            )
        if metric == "patient_count_today":
            start, end = self.day_bounds()
            count = self.patient_count(start, end)
            new_patients = self.new_patient_count(start, end)
            return ToolResult(
                citations=[ToolCitation(table="appointments", pk=start.date().isoformat(), label="today's appointments")],
                rows=[{"new_patient_count": new_patients, "patient_count": count}],
                source_query="appointment patient count plus first_visit_at count",
                tool="kpi_query",
            )
        return self.practice_summary()

    def claims_list(
        self, *, age_min_days: int | None = None, carrier: str | None = None, limit: int = 20, status: str | None = None
    ) -> ToolResult:
        self.require_models()
        now = self.anchor()
        stmt = (
            select(Claim.id, Claim.status, Claim.total_billed_cents, Claim.total_paid_cents, Claim.submitted_at, Patient.first_name, Patient.last_name, InsuranceCarrier.name)
            .join(Patient, Claim.patient_id == Patient.id)
            .outerjoin(InsurancePlan, Claim.plan_id == InsurancePlan.id)
            .outerjoin(InsuranceCarrier, InsurancePlan.carrier_id == InsuranceCarrier.id)
            .where(Claim.tenant_id == self.tenant_id)
        )
        if status in {"denied", "ready", "submitted", "appealed", "paid"}:
            stmt = stmt.where(Claim.status == status)
        elif status == "unpaid":
            stmt = stmt.where(Claim.status.notin_(["paid", "closed"]), Claim.total_billed_cents > Claim.total_paid_cents)
        if carrier:
            stmt = stmt.where(func.lower(InsuranceCarrier.name).like(f"%{carrier.lower()}%"))
        if age_min_days is not None:
            stmt = stmt.where((func.julianday(now) - func.julianday(Claim.submitted_at)) >= age_min_days)
        rows = []
        for row in self.db.execute(stmt.order_by(Claim.submitted_at.asc()).limit(limit)).all():
            age = (now - ensure_utc(row.submitted_at)).days if row.submitted_at else None
            rows.append(
                {
                    "age_days": age,
                    "carrier": row.name,
                    "claim_id": row.id,
                    "outstanding_cents": int(row.total_billed_cents or 0) - int(row.total_paid_cents or 0),
                    "patient_name": f"{row.first_name} {row.last_name}",
                    "status": row.status,
                }
            )
        return ToolResult(
            citations=[ToolCitation(table="claims", pk=str(item["claim_id"]), label=str(item["claim_id"])[:8]) for item in rows[:5]],
            rows=rows,
            source_query="claims joined to patients, plans, and carriers",
            tool="claims_list",
        )

    def provider_scorecards(self, window: TimeWindow, *, provider_type: str | None = None) -> ToolResult:
        self.require_models()
        start, end = self.bounds_for(window)
        duration_hours = (func.julianday(Appointment.scheduled_end) - func.julianday(Appointment.scheduled_start)) * 24
        stmt = (
            select(Provider.id, Provider.full_name, Provider.type, func.coalesce(func.sum(Procedure.fee_cents), 0), func.count(distinct(Appointment.id)), func.coalesce(func.sum(duration_hours), 0.0))
            .join(Appointment, Appointment.provider_id == Provider.id)
            .join(Procedure, Procedure.appointment_id == Appointment.id)
            .where(Provider.tenant_id == self.tenant_id, Appointment.scheduled_start >= start, Appointment.scheduled_start < end)
            .group_by(Provider.id, Provider.full_name, Provider.type)
            .order_by(func.coalesce(func.sum(Procedure.fee_cents), 0).desc())
        )
        if provider_type:
            stmt = stmt.where(Provider.type == provider_type)
        rows = [
            {
                "hours": round(float(hours or 0), 2),
                "production_cents": int(production or 0),
                "production_per_hour_cents": round((int(production or 0) / float(hours or 1)), 2),
                "provider_id": provider_id,
                "provider_name": name,
                "provider_type": kind,
                "visits": int(visits or 0),
            }
            for provider_id, name, kind, production, visits, hours in self.db.execute(stmt.limit(10)).all()
        ]
        return ToolResult(
            citations=[ToolCitation(table="providers", pk=str(item["provider_id"]), label=str(item["provider_name"])) for item in rows[:3]],
            rows=rows,
            source_query="procedures grouped by provider and chair hours",
            tool="provider_scorecards",
        )

    def schedule_gaps(self, target_date: date | None = None) -> ToolResult:
        self.require_models()
        day = target_date or self.anchor().date()
        day_start = datetime.combine(day, time.min, tzinfo=UTC)
        business_start = datetime.combine(day, time(hour=8), tzinfo=UTC)
        business_end = datetime.combine(day, time(hour=17), tzinfo=UTC)
        day_end = day_start + timedelta(days=1)
        operatories = self.db.execute(
            select(Operatory.id, Operatory.name).where(Operatory.tenant_id == self.tenant_id).order_by(Operatory.name)
        ).all()
        appts = self.db.execute(
            select(Appointment.operatory_id, Appointment.scheduled_start, Appointment.scheduled_end, Provider.type)
            .join(Provider, Appointment.provider_id == Provider.id)
            .where(Appointment.tenant_id == self.tenant_id, Appointment.scheduled_start >= day_start, Appointment.scheduled_start < day_end, Appointment.status.in_(["scheduled", "confirmed", "arrived", "completed"]))
            .order_by(Appointment.scheduled_start)
        ).all()
        by_op: dict[str, list[tuple[datetime, datetime, str]]] = defaultdict(list)
        for op_id, starts, ends, provider_type in appts:
            by_op[op_id].append((ensure_utc(starts), ensure_utc(ends), provider_type))
        rows: list[dict[str, Any]] = []
        for op_id, op_name in operatories:
            cursor = business_start
            kind = "restorative"
            for starts, ends, provider_type in by_op.get(op_id, []):
                gap_min = int((starts - cursor).total_seconds() // 60)
                if gap_min >= 30:
                    rows.extend(gap_chunks(op_id, op_name, cursor, gap_min, kind))
                cursor = max(cursor, ends)
                kind = "hygiene" if provider_type == "hygienist" else "restorative"
            tail = int((business_end - cursor).total_seconds() // 60)
            if tail >= 30:
                rows.extend(gap_chunks(op_id, op_name, cursor, tail, kind))
        return ToolResult(
            citations=[ToolCitation(table="appointments", pk=day.isoformat(), label="computed schedule gaps")],
            rows=rows[:12],
            source_query="appointment intervals by operatory split into bookable windows",
            tool="schedule_gaps",
        )

    def recall_score(self, *, limit: int = 10) -> ToolResult:
        self.require_models()
        now = self.anchor()
        rows = self.db.execute(
            select(RecallTarget.id, RecallTarget.due_at, RecallTarget.updated_at, Patient.id, Patient.first_name, Patient.last_name, InsuranceCarrier.name)
            .join(Patient, RecallTarget.patient_id == Patient.id)
            .outerjoin(InsurancePlan, Patient.primary_insurance_id == InsurancePlan.id)
            .outerjoin(InsuranceCarrier, InsurancePlan.carrier_id == InsuranceCarrier.id)
            .where(RecallTarget.tenant_id == self.tenant_id, RecallTarget.status == "due")
            .order_by(RecallTarget.due_at.asc())
            .limit(limit)
        ).all()
        patient_ids = [row[3] for row in rows]
        values = self.unscheduled_values(patient_ids)
        result_rows = []
        for recall_id, due_at, updated_at, patient_id, first, last, carrier in rows:
            overdue_days = max((now.date() - ensure_utc(due_at).date()).days, 0)
            last_touch_days = max((now.date() - ensure_utc(updated_at).date()).days, 0)
            value_cents = values.get(patient_id, 0)
            score = round(min(0.96, 0.52 + min(overdue_days / 240, 0.2) + min(value_cents / 500000, 0.18) + (0.08 if carrier else 0)), 2)
            result_rows.append(
                {
                    "insurance": carrier,
                    "last_touch_days": last_touch_days,
                    "overdue_days": overdue_days,
                    "patient_id": patient_id,
                    "patient_name": f"{first} {last}",
                    "recall_id": recall_id,
                    "score": score,
                    "unscheduled_value_cents": value_cents,
                }
            )
        result_rows.sort(key=lambda item: item["score"], reverse=True)
        return ToolResult(
            citations=[ToolCitation(table="recall_targets", pk=str(item["recall_id"]), label=str(item["patient_name"])) for item in result_rows[:5]],
            rows=result_rows,
            source_query="recall targets scored from due date, plan value, insurance, and last touch",
            tool="recall_score_and_rank",
        )

    def patient_search(self, entities: ExtractedEntities) -> ToolResult:
        self.require_models()
        patient_id = entities.patient_id
        stmt = select(Patient).where(Patient.tenant_id == self.tenant_id)
        if patient_id:
            stmt = stmt.where(Patient.id == patient_id)
        elif entities.patient_name:
            term = f"%{entities.patient_name.lower().split()[-1]}%"
            stmt = stmt.where(func.lower(Patient.last_name).like(term) | func.lower(Patient.first_name).like(term))
        patient = self.db.scalar(stmt.order_by(Patient.last_name).limit(1))
        if patient is None:
            return ToolResult(citations=[], rows=[], source_query="patient search returned no rows", tool="patient_search")
        last_visit = self.db.scalar(
            select(func.max(Appointment.scheduled_start)).where(Appointment.tenant_id == self.tenant_id, Appointment.patient_id == patient.id, Appointment.status.in_(["completed", "arrived", "confirmed", "scheduled"]))
        )
        balance = self.db.scalar(
            select(func.coalesce(func.sum(LedgerEntry.amount_cents), 0)).where(LedgerEntry.tenant_id == self.tenant_id, LedgerEntry.patient_id == patient.id)
        )
        treatment_value = self.unscheduled_values([patient.id]).get(patient.id, 0)
        row = {
            "balance_cents": int(balance or 0),
            "email": patient.email,
            "last_visit": ensure_utc(last_visit).isoformat() if last_visit else None,
            "patient_id": patient.id,
            "patient_name": f"{patient.first_name} {patient.last_name}",
            "phone": patient.phone,
            "status": patient.status,
            "unscheduled_value_cents": treatment_value,
        }
        return ToolResult(
            citations=[ToolCitation(table="patients", pk=patient.id, label=row["patient_name"])],
            rows=[row],
            source_query="patient row joined to ledger balance, appointments, and treatment plans",
            tool="patient_search",
        )

    def daysheet_generate(self, window: TimeWindow | None = None) -> ToolResult:
        start, end = self.bounds_for(window or extract_time_window("today"))
        production = self.production_cents(start, end)
        collections = self.ledger_cents("payment", start, end)
        writeoffs = self.ledger_cents("writeoff", start, end)
        unposted = self.unposted_check(start.date()).rows
        ready_claims = self.claims_list(status="ready", limit=50).rows
        return ToolResult(
            citations=[
                ToolCitation(table="procedures", pk=start.date().isoformat(), label="production"),
                ToolCitation(table="ledger_entries", pk=start.date().isoformat(), label="collections"),
                ToolCitation(table="claims", pk="ready", label="ready claims"),
            ],
            rows=[
                {
                    "appointment_count": self.appointment_count(start, end),
                    "collections_cents": collections,
                    "production_cents": production,
                    "ready_claim_count": len(ready_claims),
                    "ready_claims_cents": sum(int(row["outstanding_cents"]) for row in ready_claims),
                    "unposted_count": len(unposted),
                    "writeoff_cents": writeoffs,
                }
            ],
            source_query="procedures, ledger entries, ready claims, and unposted appointment checks",
            tool="daysheet_generate",
        )

    def morning_briefing(self) -> ToolResult:
        start, end = self.day_bounds()
        production = self.production_cents(start, end)
        target = self.target_cents(start, end)
        patient_count = self.patient_count(start, end)
        new_patients = self.new_patient_count(start, end)
        cancelled = self.cancelled_count(start, end)
        gaps = self.schedule_gaps(start.date()).rows
        recall = self.recall_score(limit=4).rows
        return ToolResult(
            citations=[
                ToolCitation(table="appointments", pk=start.date().isoformat(), label="today's schedule"),
                ToolCitation(table="recall_targets", pk="top-4", label="recall candidates"),
            ],
            rows=[
                {
                    "cancelled_count": cancelled,
                    "gap_cents": max(target - production, 0),
                    "gap_count": len(gaps),
                    "new_patient_count": new_patients,
                    "patient_count": patient_count,
                    "production_cents": production,
                    "recall_candidate_count": len(recall),
                    "target_cents": target,
                    "top_recall": recall[0] if recall else None,
                }
            ],
            source_query="morning briefing from appointments, procedures, targets, and recall scoring",
            tool="morning_briefing",
        )

    def ar_aging_report(self) -> ToolResult:
        self.require_models()
        now = self.anchor()
        rows = self.db.execute(
            select(
                case(
                    ((func.julianday(now) - func.julianday(Claim.submitted_at)) <= 30, "0-30"),
                    ((func.julianday(now) - func.julianday(Claim.submitted_at)) <= 60, "31-60"),
                    ((func.julianday(now) - func.julianday(Claim.submitted_at)) <= 90, "61-90"),
                    else_="90+",
                ),
                func.count(Claim.id),
                func.coalesce(func.sum(Claim.total_billed_cents - Claim.total_paid_cents), 0),
            )
            .where(Claim.tenant_id == self.tenant_id, Claim.status.notin_(["paid", "closed"]), Claim.total_billed_cents > Claim.total_paid_cents)
            .group_by("bucket")
        ).all()
        result_rows = [{"bucket": bucket, "claim_count": int(count or 0), "outstanding_cents": int(total or 0)} for bucket, count, total in rows]
        return ToolResult(
            citations=[ToolCitation(table="claims", pk="ar-aging", label="open claims")],
            rows=result_rows,
            source_query="open claims grouped by submitted_at aging bucket",
            tool="ar_aging_analysis",
        )

    def unposted_check(self, target_date: date) -> ToolResult:
        self.require_models()
        start = datetime.combine(target_date, time.min, tzinfo=UTC)
        end = start + timedelta(days=1)
        rows = self.db.execute(
            select(Appointment.id, Appointment.scheduled_start, Patient.first_name, Patient.last_name, Operatory.name)
            .join(Patient, Appointment.patient_id == Patient.id)
            .join(Operatory, Appointment.operatory_id == Operatory.id)
            .outerjoin(Procedure, Procedure.appointment_id == Appointment.id)
            .where(Appointment.tenant_id == self.tenant_id, Appointment.status == "completed", Appointment.scheduled_start >= start, Appointment.scheduled_start < end, Procedure.id.is_(None))
            .limit(20)
        ).all()
        return ToolResult(
            citations=[ToolCitation(table="appointments", pk=str(row.id), label="unposted") for row in rows[:5]],
            rows=[
                {
                    "appointment_id": row.id,
                    "operatory": row.name,
                    "patient_name": f"{row.first_name} {row.last_name}",
                    "scheduled_start": ensure_utc(row.scheduled_start).isoformat(),
                }
                for row in rows
            ],
            source_query="completed appointments left joined to procedures where no procedure exists",
            tool="unposted_procedures_check",
        )

    def period_compare(self, metric: str) -> ToolResult:
        current = extract_time_window("this month")
        prior = extract_time_window("last month")
        current_value = self.production_cents(current.start, current.end)
        prior_value = self.production_cents(prior.start, prior.end)
        return ToolResult(
            citations=[ToolCitation(table="procedures", pk=f"{prior.start.date()}:{current.end.date()}", label="period comparison")],
            rows=[{"current_cents": current_value, "delta_cents": current_value - prior_value, "metric": metric, "prior_cents": prior_value}],
            source_query="procedure production compared between current and prior windows",
            tool="period_compare",
        )

    def recall_effectiveness(self) -> ToolResult:
        self.require_models()
        now = self.anchor()
        due = int(self.db.scalar(select(func.count(RecallTarget.id)).where(RecallTarget.tenant_id == self.tenant_id, RecallTarget.status == "due", RecallTarget.due_at <= now)) or 0)
        contacted = int(self.db.scalar(select(func.count(RecallTarget.id)).where(RecallTarget.tenant_id == self.tenant_id, RecallTarget.status == "due", RecallTarget.updated_at >= now - timedelta(days=30))) or 0)
        rows = self.provider_scorecards(extract_time_window("this month"), provider_type="hygienist").rows
        return ToolResult(
            citations=[ToolCitation(table="recall_targets", pk="due", label="overdue recall")],
            rows=[{"contacted_30d": contacted, "overdue_count": due, "top_hygienist": rows[0] if rows else None}],
            source_query="recall target due counts and hygienist scorecards",
            tool="recall_effectiveness",
        )

    def denial_rate_compare(self) -> ToolResult:
        self.require_models()
        rows = self.db.execute(
            select(InsuranceCarrier.name, func.count(Claim.id), func.sum(case((Claim.status == "denied", 1), else_=0)))
            .join(InsurancePlan, Claim.plan_id == InsurancePlan.id)
            .join(InsuranceCarrier, InsurancePlan.carrier_id == InsuranceCarrier.id)
            .where(Claim.tenant_id == self.tenant_id, func.lower(InsuranceCarrier.name).in_(["delta dental", "cigna"]))
            .group_by(InsuranceCarrier.name)
        ).all()
        result_rows = [{"carrier": name, "claim_count": int(count or 0), "denial_count": int(denied or 0), "denial_rate": round((denied or 0) / (count or 1), 4)} for name, count, denied in rows]
        return ToolResult(
            citations=[ToolCitation(table="claims", pk="carrier-denials", label="carrier denial comparison")],
            rows=result_rows,
            source_query="claims grouped by insurance carrier with denied status count",
            tool="carrier_compare",
        )

    def operatory_productivity(self) -> ToolResult:
        self.require_models()
        window = extract_time_window("this month")
        duration_hours = (func.julianday(Appointment.scheduled_end) - func.julianday(Appointment.scheduled_start)) * 24
        rows = self.db.execute(
            select(Operatory.id, Operatory.name, func.coalesce(func.sum(Procedure.fee_cents), 0), func.coalesce(func.sum(duration_hours), 0.0))
            .join(Appointment, Appointment.operatory_id == Operatory.id)
            .join(Procedure, Procedure.appointment_id == Appointment.id)
            .where(Operatory.tenant_id == self.tenant_id, Appointment.scheduled_start >= window.start, Appointment.scheduled_start < window.end)
            .group_by(Operatory.id, Operatory.name)
            .order_by((func.coalesce(func.sum(Procedure.fee_cents), 0) / func.nullif(func.coalesce(func.sum(duration_hours), 0.0), 0)).desc())
            .limit(5)
        ).all()
        result_rows = [
            {
                "hours": round(float(hours or 0), 2),
                "operatory": name,
                "operatory_id": op_id,
                "production_cents": int(production or 0),
                "production_per_hour_cents": round(int(production or 0) / float(hours or 1), 2),
            }
            for op_id, name, production, hours in rows
        ]
        return ToolResult(
            citations=[ToolCitation(table="operatories", pk=str(row["operatory_id"]), label=str(row["operatory"])) for row in result_rows[:3]],
            rows=result_rows,
            source_query="procedures by operatory divided by appointment chair hours",
            tool="operatory_scorecards",
        )

    def denied_recovery_estimate(self) -> ToolResult:
        rows = self.claims_list(status="denied", age_min_days=0, limit=100).rows
        total = sum(int(row["outstanding_cents"]) for row in rows)
        return ToolResult(
            citations=[ToolCitation(table="claims", pk=str(row["claim_id"]), label=str(row["claim_id"])[:8]) for row in rows[:5]],
            rows=[{"claim_count": len(rows), "recoverable_cents": total, "weighted_recovery_cents": int(total * 0.62)}],
            source_query="denied claim outstanding balance with 62 percent conservative appeal recovery model",
            tool="denied_recovery_estimate",
        )

    def hitl_preview(self, action: str, entities: ExtractedEntities) -> HITLRequestPreview:
        claim_id = entities.claim_ids[0] if entities.claim_ids else ""
        if not claim_id and action in {"claim_post", "claim_appeal"}:
            rows = self.claims_list(status="ready" if action == "claim_post" else "denied", limit=1).rows
            claim_id = str(rows[0]["claim_id"]) if rows else ""
        return HITLRequestPreview(
            action=action,
            after={"status": "submitted" if action == "claim_post" else "appealed"},
            before={"status": "ready" if action == "claim_post" else "denied"},
            citations=[ToolCitation(table="claims", pk=claim_id, label=claim_id[:8])],
            resource_id=claim_id,
            resource_type="claim" if "claim" in action else "appointment",
            tool_trace=["intent_classifier", "entity_extractor", action],
        )

    def bounds_for(self, window: TimeWindow) -> tuple[datetime, datetime]:
        return window.start, window.end

    def day_bounds(self) -> tuple[datetime, datetime]:
        anchor = self.anchor()
        start = datetime(anchor.year, anchor.month, anchor.day, tzinfo=UTC)
        return start, start + timedelta(days=1)

    def anchor(self) -> datetime:
        self.require_models()
        value = self.db.scalar(select(func.max(Appointment.scheduled_start)).where(Appointment.tenant_id == self.tenant_id))
        return ensure_utc(value) if value else DEMO_ANCHOR

    def production_cents(self, start: datetime, end: datetime) -> int:
        self.require_models()
        return int(self.db.scalar(select(func.coalesce(func.sum(Procedure.fee_cents), 0)).where(Procedure.tenant_id == self.tenant_id, Procedure.posted_at >= start, Procedure.posted_at < end)) or 0)

    def target_cents(self, start: datetime, end: datetime) -> int:
        self.require_models()
        hours = (func.julianday(Appointment.scheduled_end) - func.julianday(Appointment.scheduled_start)) * 24
        stmt = (
            select(func.coalesce(func.sum(hours * Provider.hourly_target_production_cents), 0))
            .select_from(Appointment)
            .join(Provider, Appointment.provider_id == Provider.id)
            .where(
                Appointment.tenant_id == self.tenant_id,
                Appointment.scheduled_start >= start,
                Appointment.scheduled_start < end,
            )
        )
        return int(self.db.scalar(stmt) or 0)

    def net_production_cents(self, start: datetime, end: datetime) -> int:
        return self.production_cents(start, end) - self.ledger_cents("writeoff", start, end)

    def ledger_cents(self, kind: str, start: datetime, end: datetime) -> int:
        self.require_models()
        return int(self.db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount_cents), 0)).where(LedgerEntry.tenant_id == self.tenant_id, LedgerEntry.type == kind, LedgerEntry.posted_at >= start, LedgerEntry.posted_at < end)) or 0)

    def appointment_count(self, start: datetime, end: datetime) -> int:
        self.require_models()
        return int(self.db.scalar(select(func.count(distinct(Appointment.id))).where(Appointment.tenant_id == self.tenant_id, Appointment.scheduled_start >= start, Appointment.scheduled_start < end)) or 0)

    def patient_count(self, start: datetime, end: datetime) -> int:
        self.require_models()
        return int(self.db.scalar(select(func.count(distinct(Appointment.patient_id))).where(Appointment.tenant_id == self.tenant_id, Appointment.scheduled_start >= start, Appointment.scheduled_start < end)) or 0)

    def new_patient_count(self, start: datetime, end: datetime) -> int:
        self.require_models()
        return int(self.db.scalar(select(func.count(Patient.id)).where(Patient.tenant_id == self.tenant_id, Patient.first_visit_at >= start, Patient.first_visit_at < end)) or 0)

    def cancelled_count(self, start: datetime, end: datetime) -> int:
        self.require_models()
        return int(self.db.scalar(select(func.count(Appointment.id)).where(Appointment.tenant_id == self.tenant_id, Appointment.scheduled_start >= start, Appointment.scheduled_start < end, Appointment.status.in_(["cancelled", "same_day_cancel", "no_show"]))) or 0)

    def unscheduled_values(self, patient_ids: list[str]) -> dict[str, int]:
        self.require_models()
        if not patient_ids:
            return {}
        rows = self.db.execute(
            select(TreatmentPlan.patient_id, func.coalesce(func.sum(TreatmentPlanProcedure.fee_cents), 0))
            .join(TreatmentPlanProcedure, TreatmentPlanProcedure.treatment_plan_id == TreatmentPlan.id)
            .where(TreatmentPlan.tenant_id == self.tenant_id, TreatmentPlan.patient_id.in_(patient_ids), TreatmentPlan.status.in_(["presented", "accepted"]))
            .group_by(TreatmentPlan.patient_id)
        ).all()
        return {patient_id: int(value or 0) for patient_id, value in rows}

    def practice_summary(self) -> ToolResult:
        window = extract_time_window("this year")
        return ToolResult(
            citations=[ToolCitation(table="appointments", pk="practice-summary", label="year-to-date visits")],
            rows=[{"appointment_count": self.appointment_count(window.start, window.end), "patient_count": self.patient_count(window.start, window.end)}],
            source_query="appointment and patient counts for practice summary",
            tool="practice_summary",
        )

    def require_models(self) -> None:
        global Appointment
        global Claim
        global ClaimProcedure
        global InsuranceCarrier
        global InsurancePlan
        global LedgerEntry
        global Operatory
        global Patient
        global Procedure
        global Provider
        global RecallTarget
        global TreatmentPlan
        global TreatmentPlanProcedure
        if Appointment is None:
            from denta_api.models import (
                Appointment as _Appointment,
                Claim as _Claim,
                ClaimProcedure as _ClaimProcedure,
                InsuranceCarrier as _InsuranceCarrier,
                InsurancePlan as _InsurancePlan,
                LedgerEntry as _LedgerEntry,
                Operatory as _Operatory,
                Patient as _Patient,
                Procedure as _Procedure,
                Provider as _Provider,
                RecallTarget as _RecallTarget,
                TreatmentPlan as _TreatmentPlan,
                TreatmentPlanProcedure as _TreatmentPlanProcedure,
            )

            Appointment = _Appointment
            Claim = _Claim
            ClaimProcedure = _ClaimProcedure
            InsuranceCarrier = _InsuranceCarrier
            InsurancePlan = _InsurancePlan
            LedgerEntry = _LedgerEntry
            Operatory = _Operatory
            Patient = _Patient
            Procedure = _Procedure
            Provider = _Provider
            RecallTarget = _RecallTarget
            TreatmentPlan = _TreatmentPlan
            TreatmentPlanProcedure = _TreatmentPlanProcedure


def gap_chunks(op_id: str, op_name: str, starts: datetime, duration_min: int, kind: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    cursor = starts
    remaining = duration_min
    while remaining >= 30:
        chunk = 120 if remaining >= 120 else 90 if remaining >= 90 else 60 if remaining >= 60 else 30
        hourly = 22000 if kind == "hygiene" else 65000
        rows.append(
            {
                "duration_min": chunk,
                "estimated_production_cents": int(hourly * chunk / 60),
                "gap_id": f"{op_id}:{cursor.isoformat()}",
                "kind": "hygiene recall" if kind == "hygiene" else "restorative visit",
                "operatory": op_name,
                "operatory_id": op_id,
                "starts_at": cursor.isoformat(),
            }
        )
        cursor += timedelta(minutes=chunk)
        remaining -= chunk
    return rows


def ensure_utc(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)
