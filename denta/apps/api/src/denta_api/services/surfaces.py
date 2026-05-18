from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

from denta_api.schemas import (
    HuddleAppointmentRow,
    HuddleRecallCandidate,
    HuddleSurfaceResponse,
    SurfaceMoneyMetric,
)
from denta_api.services.od_cache import OpenDentalCacheService
from opendental_client import OpenDentalClient
from opendental_client.models import Payment, ProcedureLog, Recall


OpenDentalClientFactory = Callable[[], OpenDentalClient]


class HuddleSurfaceService:
    def __init__(
        self,
        cache: OpenDentalCacheService,
        *,
        client_factory: OpenDentalClientFactory | None,
    ) -> None:
        self.cache = cache
        self.client_factory = client_factory

    async def surface_for_date(self, *, tenant_id: str, day: date) -> HuddleSurfaceResponse:
        appointment_client = self._build_client()
        appointment_payload = await self.cache.appointments_for_date(
            tenant_id=tenant_id,
            day=day,
            client=appointment_client,
        )
        reporting_client = self._build_client()
        month_start = day.replace(day=1)
        recall_end = day + timedelta(days=30)
        async with reporting_client as client:
            procedurelogs = await client.list_procedurelogs(
                dateStart=month_start.isoformat(),
                dateEnd=day.isoformat(),
            )
            payments = await client.list_payments(
                dateStart=month_start.isoformat(),
                dateEnd=day.isoformat(),
            )
            recalls = await client.list_recalls(
                dateStart=day.isoformat(),
                dateEnd=recall_end.isoformat(),
            )
        production_cents = money_from_procedurelogs(procedurelogs)
        collections_cents = money_from_payments(payments)
        daily_goal_cents = daily_goal_from_procedurelogs(procedurelogs, day)
        fetched_at = appointment_payload.fetched_at.astimezone(UTC).isoformat()
        return HuddleSurfaceResponse(
            practice_id=tenant_id,
            date=day.isoformat(),
            fetched_at=fetched_at,
            connection_banner=appointment_payload.stale_banner,
            production=SurfaceMoneyMetric(
                value_cents=production_cents,
                source_system="opendental",
                source_query="/procedurelogs dateStart/dateEnd",
                source_refs=[f"procedurelogs:{row.proc_num}" for row in procedurelogs[:20]],
            ),
            collections=SurfaceMoneyMetric(
                value_cents=collections_cents,
                source_system="opendental",
                source_query="/payments dateStart/dateEnd",
                source_refs=[f"payments:{row.pay_num}" for row in payments[:20]],
            ),
            production_goal=SurfaceMoneyMetric(
                value_cents=daily_goal_cents,
                source_system="opendental",
                source_query="month-to-date procedurelogs average daily production",
                source_refs=[f"procedurelogs:{row.proc_num}" for row in procedurelogs[:20]],
            ),
            gap_to_goal_cents=daily_goal_cents - production_cents,
            recall_candidates=recall_candidates(recalls, procedurelogs, day),
            today=[
                HuddleAppointmentRow(
                    appointment_ref=f"AptNum {appointment.get('AptNum', 'unknown')}",
                    patient_ref=f"PatNum {appointment.get('PatNum', 'unknown')}",
                    provider_ref=f"ProvNum {appointment.get('ProvNum', 'unassigned')}",
                    operatory_ref=f"Op {appointment.get('Op', 'unassigned')}",
                    starts_at=string_or_none(appointment.get("AptDateTime")),
                    status=string_or_default(appointment.get("AptStatus"), "unknown"),
                    source_ref=f"appointments:{appointment.get('AptNum', 'unknown')}",
                )
                for appointment in appointment_payload.appointments
            ],
        )

    def _build_client(self) -> OpenDentalClient:
        if self.client_factory is not None:
            return self.client_factory()
        return self.cache.build_client()


def money_from_procedurelogs(rows: list[ProcedureLog]) -> int:
    return round(sum(float(row.proc_fee or 0) for row in rows if row.proc_fee is not None) * 100)


def money_from_payments(rows: list[Payment]) -> int:
    return round(sum(float(row.pay_amt or 0) for row in rows if row.pay_amt is not None) * 100)


def daily_goal_from_procedurelogs(rows: list[ProcedureLog], day: date) -> int:
    if not rows:
        return 0
    elapsed_days = max(day.day, 1)
    daily_average = money_from_procedurelogs(rows) / elapsed_days
    return round(daily_average * 1.08)


def recall_candidates(
    recalls: list[Recall],
    procedurelogs: list[ProcedureLog],
    day: date,
) -> list[HuddleRecallCandidate]:
    average_value = round(money_from_procedurelogs(procedurelogs) / max(len(procedurelogs), 1))
    candidates = [
        HuddleRecallCandidate(
            patient_ref=f"PatNum {recall.pat_num}",
            due_date=recall.date_due,
            likely_to_book=recall_score(recall, day),
            estimated_value_cents=average_value,
            source_ref=f"recalls:{recall.recall_num}",
        )
        for recall in recalls
    ]
    return sorted(candidates, key=lambda row: row.likely_to_book, reverse=True)[:4]


def recall_score(recall: Recall, day: date) -> float:
    due_date = parse_date(recall.date_due)
    if due_date is None:
        return 0.5
    overdue_days = max((day - due_date).days, 0)
    future_days = max((due_date - day).days, 0)
    score = 0.58 + min(overdue_days / 180, 0.28) - min(future_days / 365, 0.12)
    return round(max(0.1, min(score, 0.92)), 2)


def parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).date()
    except ValueError:
        try:
            return date.fromisoformat(value[:10])
        except ValueError:
            return None


def string_or_none(value: object) -> str | None:
    return value if isinstance(value, str) else None


def string_or_default(value: object, default: str) -> str:
    return value if isinstance(value, str) else default
