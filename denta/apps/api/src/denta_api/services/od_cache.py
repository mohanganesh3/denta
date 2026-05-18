from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta

from denta_api.models import (
    OpenDentalAppointment,
    OpenDentalClaim,
    OpenDentalClaimProc,
    OpenDentalPatient,
    OpenDentalProcedureLog,
    OpenDentalWebhookEvent,
)
from denta_api.settings import Settings
from opendental_client import OpenDentalClient, OpenDentalCredentials, OpenDentalError
from opendental_client.models import Appointment as OdAppointment
from pydantic import SecretStr
from sqlalchemy import select
from sqlalchemy.orm import Session


@dataclass(frozen=True)
class AppointmentCachePayload:
    fetched_at: datetime
    stale_banner: str | None
    appointments: list[dict[str, object]]


class OpenDentalConfigError(Exception):
    pass


class OpenDentalCacheService:
    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings

    def build_client(self) -> OpenDentalClient:
        if not self.settings.opendental_developer_key or not self.settings.opendental_customer_key:
            raise OpenDentalConfigError("Open Dental credentials are not configured")
        return OpenDentalClient(
            base_url=self.settings.opendental_base_url,
            credentials=OpenDentalCredentials(
                developer_key=SecretStr(self.settings.opendental_developer_key),
                customer_key=SecretStr(self.settings.opendental_customer_key),
            ),
            min_interval_seconds=self.settings.opendental_min_interval_seconds,
        )

    async def appointments_for_date(
        self,
        *,
        tenant_id: str,
        day: date,
        client: OpenDentalClient | None = None,
    ) -> AppointmentCachePayload:
        now = datetime.now(UTC)
        cached = self._cached_appointments(tenant_id=tenant_id, day=day, now=now)
        if cached:
            return self._appointment_payload(cached, stale_banner=None)

        od_client = client or self.build_client()
        try:
            async with od_client as active_client:
                appointments = await active_client.list_appointments(
                    dateStart=day.isoformat(),
                    dateEnd=day.isoformat(),
                )
        except (OpenDentalConfigError, OpenDentalError):
            stale = self._stale_appointments(tenant_id=tenant_id, day=day)
            if stale:
                minutes = int((now - max(row.fetched_at for row in stale)).total_seconds() // 60)
                return self._appointment_payload(
                    stale,
                    stale_banner=(
                        "Open Dental connection paused — showing last-synced data "
                        f"from {minutes} min ago."
                    ),
                )
            raise

        rows = self._upsert_appointments(tenant_id=tenant_id, appointments=appointments, now=now)
        self.db.commit()
        return self._appointment_payload(rows, stale_banner=None)

    def record_webhook(
        self,
        *,
        tenant_id: str,
        watch_table: str,
        payload: dict[str, object],
    ) -> None:
        customer_key = self._customer_key()
        now = datetime.now(UTC)
        self.db.add(
            OpenDentalWebhookEvent(
                tenant_id=tenant_id,
                customer_key=customer_key,
                watch_table=watch_table,
                payload=payload,
                received_at=now,
            )
        )
        if watch_table.lower() in {"appointment", "appointments"}:
            rows = self.db.scalars(
                select(OpenDentalAppointment).where(
                    OpenDentalAppointment.tenant_id == tenant_id,
                    OpenDentalAppointment.customer_key == customer_key,
                    OpenDentalAppointment.invalidated_at.is_(None),
                )
            ).all()
            for row in rows:
                row.invalidated_at = now
        self.db.commit()

    def _cached_appointments(
        self,
        *,
        tenant_id: str,
        day: date,
        now: datetime,
    ) -> list[OpenDentalAppointment]:
        customer_key = self._customer_key()
        start, end = day_bounds(day)
        return list(
            self.db.scalars(
                select(OpenDentalAppointment)
                .where(
                    OpenDentalAppointment.tenant_id == tenant_id,
                    OpenDentalAppointment.customer_key == customer_key,
                    OpenDentalAppointment.apt_date_time >= start,
                    OpenDentalAppointment.apt_date_time < end,
                    OpenDentalAppointment.expires_at > now,
                    OpenDentalAppointment.invalidated_at.is_(None),
                )
                .order_by(OpenDentalAppointment.apt_date_time, OpenDentalAppointment.apt_num)
            )
        )

    def _stale_appointments(self, *, tenant_id: str, day: date) -> list[OpenDentalAppointment]:
        customer_key = self._customer_key()
        start, end = day_bounds(day)
        return list(
            self.db.scalars(
                select(OpenDentalAppointment)
                .where(
                    OpenDentalAppointment.tenant_id == tenant_id,
                    OpenDentalAppointment.customer_key == customer_key,
                    OpenDentalAppointment.apt_date_time >= start,
                    OpenDentalAppointment.apt_date_time < end,
                )
                .order_by(OpenDentalAppointment.apt_date_time, OpenDentalAppointment.apt_num)
            )
        )

    def _upsert_appointments(
        self,
        *,
        tenant_id: str,
        appointments: list[OdAppointment],
        now: datetime,
    ) -> list[OpenDentalAppointment]:
        customer_key = self._customer_key()
        expires_at = now + timedelta(seconds=self.settings.opendental_appointment_ttl_seconds)
        rows: list[OpenDentalAppointment] = []
        for appointment in appointments:
            payload = appointment.model_dump(by_alias=True, exclude_none=True, mode="json")
            apt_datetime = parse_od_datetime(appointment.apt_date_time)
            row = self.db.scalar(
                select(OpenDentalAppointment).where(
                    OpenDentalAppointment.tenant_id == tenant_id,
                    OpenDentalAppointment.customer_key == customer_key,
                    OpenDentalAppointment.apt_num == appointment.apt_num,
                )
            )
            if row is None:
                row = OpenDentalAppointment(
                    tenant_id=tenant_id,
                    customer_key=customer_key,
                    apt_num=appointment.apt_num,
                    pat_num=appointment.pat_num,
                    prov_num=appointment.prov_num,
                    op_num=appointment.op,
                    apt_status=appointment.apt_status,
                    apt_date_time=apt_datetime,
                    payload=payload,
                    etag_hash=stable_hash(payload),
                    fetched_at=now,
                    expires_at=expires_at,
                )
                self.db.add(row)
            else:
                row.pat_num = appointment.pat_num
                row.prov_num = appointment.prov_num
                row.op_num = appointment.op
                row.apt_status = appointment.apt_status
                row.apt_date_time = apt_datetime
                row.payload = payload
                row.etag_hash = stable_hash(payload)
                row.fetched_at = now
                row.expires_at = expires_at
                row.invalidated_at = None
            rows.append(row)
        return sorted(rows, key=lambda item: (item.apt_date_time or datetime.min, item.apt_num))

    def _appointment_payload(
        self,
        rows: list[OpenDentalAppointment],
        *,
        stale_banner: str | None,
    ) -> AppointmentCachePayload:
        fetched_at = max((row.fetched_at for row in rows), default=datetime.now(UTC))
        return AppointmentCachePayload(
            fetched_at=fetched_at,
            stale_banner=stale_banner,
            appointments=[dict(row.payload) for row in rows],
        )

    def _customer_key(self) -> str:
        if not self.settings.opendental_customer_key:
            raise OpenDentalConfigError("Open Dental customer key is not configured")
        digest = hashlib.sha256(self.settings.opendental_customer_key.encode()).hexdigest()
        return digest[:24]


def stable_hash(payload: dict[str, object]) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(encoded.encode()).hexdigest()


def parse_od_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    normalized = value.replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def day_bounds(day: date) -> tuple[datetime, datetime]:
    start = datetime.combine(day, time.min, tzinfo=UTC)
    return start, start + timedelta(days=1)


OD_CACHE_TABLES = (
    OpenDentalPatient,
    OpenDentalAppointment,
    OpenDentalProcedureLog,
    OpenDentalClaim,
    OpenDentalClaimProc,
)
