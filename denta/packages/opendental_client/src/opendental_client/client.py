from __future__ import annotations

import asyncio
import random
import time
from collections.abc import Mapping
from typing import TypeVar, cast

import httpx
from pydantic import BaseModel

from opendental_client.models import (
    Appointment,
    AppointmentSlot,
    AppointmentType,
    AppointmentWrite,
    Carrier,
    Claim,
    ClaimProc,
    ClaimProcAdjustment,
    ClaimWrite,
    FamilyInsurance,
    InsurancePlan,
    OpenDentalCredentials,
    Operatory,
    PatientSummary,
    Payment,
    ProcedureCode,
    ProcedureLog,
    Provider,
    Recall,
    Subscription,
    SubscriptionWrite,
)

ModelT = TypeVar("ModelT", bound=BaseModel)
Query = Mapping[str, str | int | float | bool | None]


class OpenDentalError(Exception):
    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class OpenDentalClient:
    def __init__(
        self,
        *,
        base_url: str,
        credentials: OpenDentalCredentials,
        client: httpx.AsyncClient | None = None,
        min_interval_seconds: float = 5.0,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.credentials = credentials
        self.min_interval_seconds = min_interval_seconds
        self._client = client
        self._owns_client = client is None
        self._last_request_at = 0.0
        self._request_lock = asyncio.Lock()
        self._jitter = random.Random(42)

    async def __aenter__(self) -> OpenDentalClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=30.0)
        return self

    async def __aexit__(self, exc_type: object, exc: object, traceback: object) -> None:
        if self._owns_client and self._client is not None:
            await self._client.aclose()
        self._client = None

    async def get_patient(self, pat_num: int) -> PatientSummary:
        payload = await self._request("GET", f"/patients/{pat_num}")
        return PatientSummary.model_validate(payload)

    async def list_patients(
        self, **params: str | int | float | bool | None
    ) -> list[PatientSummary]:
        return await self._list_paginated("/patients", PatientSummary, params)

    async def search_patients(self, query: str) -> list[PatientSummary]:
        return await self._list_paginated(
            "/patients/Simple",
            PatientSummary,
            {"searchString": query},
        )

    async def list_appointments(
        self, **params: str | int | float | bool | None
    ) -> list[Appointment]:
        return await self._list_paginated("/appointments", Appointment, params)

    async def get_appointment(self, apt_num: int) -> Appointment:
        payload = await self._request("GET", f"/appointments/{apt_num}")
        return Appointment.model_validate(payload)

    async def create_appointment(self, appointment: AppointmentWrite) -> Appointment:
        payload = await self._request(
            "POST",
            "/appointments",
            json_body=appointment.model_dump(by_alias=True, exclude_none=True, mode="json"),
        )
        return Appointment.model_validate(payload)

    async def confirm_appointment(self, apt_num: int, confirmed: str) -> Appointment:
        payload = await self._request(
            "PUT",
            f"/appointments/{apt_num}/Confirm",
            json_body={"Confirmed": confirmed},
        )
        return Appointment.model_validate(payload)

    async def break_appointment(self, apt_num: int, note: str | None = None) -> Appointment:
        body: dict[str, object] = {}
        if note is not None:
            body["Note"] = note
        payload = await self._request("PUT", f"/appointments/{apt_num}/Break", json_body=body)
        return Appointment.model_validate(payload)

    async def appointment_slots(
        self, **params: str | int | float | bool | None
    ) -> list[AppointmentSlot]:
        return await self._list_paginated("/appointments/Slots", AppointmentSlot, params)

    async def appointment_slots_websched(
        self, **params: str | int | float | bool | None
    ) -> list[AppointmentSlot]:
        return await self._list_paginated("/appointments/SlotsWebSched", AppointmentSlot, params)

    async def list_procedurelogs(
        self, **params: str | int | float | bool | None
    ) -> list[ProcedureLog]:
        return await self._list_paginated("/procedurelogs", ProcedureLog, params)

    async def get_procedurelog(self, proc_num: int) -> ProcedureLog:
        payload = await self._request("GET", f"/procedurelogs/{proc_num}")
        return ProcedureLog.model_validate(payload)

    async def list_procedurecodes(self) -> list[ProcedureCode]:
        return await self._list_paginated("/procedurecodes", ProcedureCode, {})

    async def list_claims(self, **params: str | int | float | bool | None) -> list[Claim]:
        return await self._list_paginated("/claims", Claim, params)

    async def get_claim(self, claim_num: int) -> Claim:
        payload = await self._request("GET", f"/claims/{claim_num}")
        return Claim.model_validate(payload)

    async def create_claim(self, claim: ClaimWrite) -> Claim:
        payload = await self._request(
            "POST",
            "/claims",
            json_body=claim.model_dump(by_alias=True, exclude_none=True, mode="json"),
        )
        return Claim.model_validate(payload)

    async def update_claim(self, claim_num: int, updates: Mapping[str, object]) -> Claim:
        payload = await self._request("PUT", f"/claims/{claim_num}", json_body=dict(updates))
        return Claim.model_validate(payload)

    async def list_claimprocs(
        self, **params: str | int | float | bool | None
    ) -> list[ClaimProc]:
        return await self._list_paginated("/claimprocs", ClaimProc, params)

    async def update_claimproc_insadjust(self, adjustment: ClaimProcAdjustment) -> ClaimProc:
        payload = await self._request(
            "PUT",
            "/claimprocs/InsAdjust",
            json_body=adjustment.model_dump(by_alias=True, exclude_none=True, mode="json"),
        )
        return ClaimProc.model_validate(payload)

    async def list_recalls(self, **params: str | int | float | bool | None) -> list[Recall]:
        return await self._list_paginated("/recalls", Recall, params)

    async def list_payments(self, **params: str | int | float | bool | None) -> list[Payment]:
        return await self._list_paginated("/payments", Payment, params)

    async def list_insplans(
        self, **params: str | int | float | bool | None
    ) -> list[InsurancePlan]:
        return await self._list_paginated("/insplans", InsurancePlan, params)

    async def list_carriers(self, **params: str | int | float | bool | None) -> list[Carrier]:
        return await self._list_paginated("/carriers", Carrier, params)

    async def list_providers(self) -> list[Provider]:
        return await self._list_paginated("/providers", Provider, {})

    async def list_operatories(self) -> list[Operatory]:
        return await self._list_paginated("/operatories", Operatory, {})

    async def list_appointment_types(self) -> list[AppointmentType]:
        return await self._list_paginated("/appointmenttypes", AppointmentType, {})

    async def family_insurance(self, pat_num: int) -> list[FamilyInsurance]:
        return await self._list_paginated(
            "/familymodules/Insurance",
            FamilyInsurance,
            {"PatNum": pat_num},
        )

    async def list_subscriptions(self) -> list[Subscription]:
        return await self._list_paginated("/subscriptions", Subscription, {})

    async def create_subscription(self, subscription: SubscriptionWrite) -> Subscription:
        payload = await self._request(
            "POST",
            "/subscriptions",
            json_body=subscription.model_dump(by_alias=True, exclude_none=True, mode="json"),
        )
        return Subscription.model_validate(payload)

    async def register_appointments_subscription(self, url: str) -> Subscription:
        return await self.create_subscription(
            SubscriptionWrite(WatchTable="Appointment", PollingSeconds=5, EndPointUrl=url)
        )

    async def _list_paginated(
        self,
        path: str,
        model: type[ModelT],
        params: Query,
    ) -> list[ModelT]:
        rows: list[ModelT] = []
        offset = 0
        limit = 100
        while True:
            page_params: dict[str, str | int | float | bool] = {
                key: value for key, value in params.items() if value is not None
            }
            page_params["Limit"] = limit
            page_params["Offset"] = offset
            payload = await self._request("GET", path, params=page_params)
            if not isinstance(payload, list):
                raise OpenDentalError(f"{path} returned a non-list response")
            rows.extend(model.model_validate(row) for row in payload)
            if len(payload) < limit:
                break
            offset += limit
        return rows

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: Query | None = None,
        json_body: Mapping[str, object] | None = None,
    ) -> object:
        client = self._client
        if client is None:
            raise OpenDentalError("Open Dental client must be used as an async context manager")
        headers = {"Authorization": self.credentials.authorization_header}
        url = f"{self.base_url}{path}"
        delays = (0.25, 0.5, 1.0, 2.0, 4.0)
        for attempt, delay in enumerate(delays):
            await self._respect_throttle()
            response = await client.request(
                method,
                url,
                params={key: value for key, value in (params or {}).items() if value is not None},
                json=json_body,
                headers=headers,
            )
            if response.status_code == 429 and attempt < len(delays) - 1:
                await asyncio.sleep(self._retry_delay(response, delay))
                continue
            if response.status_code >= 400:
                raise OpenDentalError(
                    self._error_message(response),
                    status_code=response.status_code,
                )
            if not response.content:
                return {}
            return cast(object, response.json())
        raise OpenDentalError("Open Dental request exceeded retry budget")

    async def _respect_throttle(self) -> None:
        async with self._request_lock:
            if self.min_interval_seconds <= 0:
                self._last_request_at = time.monotonic()
                return
            elapsed = time.monotonic() - self._last_request_at
            wait_for = self.min_interval_seconds - elapsed
            if wait_for > 0:
                await asyncio.sleep(wait_for)
            self._last_request_at = time.monotonic()

    def _retry_delay(self, response: httpx.Response, fallback: float) -> float:
        retry_after = response.headers.get("Retry-After")
        if retry_after is not None:
            try:
                return float(retry_after)
            except ValueError:
                pass
        return fallback + self._jitter.uniform(0.0, 0.1)

    def _error_message(self, response: httpx.Response) -> str:
        try:
            payload = response.json()
        except ValueError:
            return response.text or f"Open Dental returned HTTP {response.status_code}"
        if isinstance(payload, dict):
            message = payload.get("Message") or payload.get("message") or payload.get("error")
            if isinstance(message, str):
                return message
        return f"Open Dental returned HTTP {response.status_code}"
