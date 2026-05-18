from __future__ import annotations

from collections.abc import Mapping

import httpx
from pydantic import BaseModel

from gusto_client.models import (
    GustoCompensation,
    GustoEmployee,
    GustoPayroll,
    GustoPaySchedule,
)


class GustoError(Exception):
    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class GustoClient:
    def __init__(
        self,
        *,
        base_url: str,
        company_uuid: str,
        access_token: str,
        api_version: str = "2025-06-15",
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.company_uuid = company_uuid
        self.access_token = access_token
        self.api_version = api_version
        self._client = client
        self._owns_client = client is None

    async def __aenter__(self) -> GustoClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=30.0)
        return self

    async def __aexit__(self, exc_type: object, exc: object, traceback: object) -> None:
        if self._owns_client and self._client is not None:
            await self._client.aclose()
        self._client = None

    async def list_employees(self) -> list[GustoEmployee]:
        payload = await self._request("GET", f"/v1/companies/{self.company_uuid}/employees")
        return parse_list(payload, GustoEmployee)

    async def list_pay_schedules(self) -> list[GustoPaySchedule]:
        payload = await self._request("GET", f"/v1/companies/{self.company_uuid}/pay_schedules")
        return parse_list(payload, GustoPaySchedule)

    async def list_payrolls(self) -> list[GustoPayroll]:
        payload = await self._request("GET", f"/v1/companies/{self.company_uuid}/payrolls")
        return parse_list(payload, GustoPayroll)

    async def list_employee_compensations(self, employee_uuid: str) -> list[GustoCompensation]:
        payload = await self._request("GET", f"/v1/employees/{employee_uuid}/compensations")
        return parse_list(payload, GustoCompensation)

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: Mapping[str, str] | None = None,
    ) -> object:
        client = self._client
        if client is None:
            raise GustoError("Gusto client must be used as an async context manager")
        response = await client.request(
            method,
            f"{self.base_url}{path}",
            params=params,
            headers={
                "Authorization": f"Bearer {self.access_token}",
                "Accept": "application/json",
                "X-Gusto-API-Version": self.api_version,
            },
        )
        if response.status_code >= 400:
            raise GustoError(error_message(response), status_code=response.status_code)
        if not response.content:
            return {}
        return response.json()


def parse_list[ModelT: BaseModel](payload: object, model: type[ModelT]) -> list[ModelT]:
    if not isinstance(payload, list):
        raise GustoError("Gusto list endpoint returned a non-list response")
    return [model.model_validate(item) for item in payload]


def error_message(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        return response.text or f"Gusto returned HTTP {response.status_code}"
    if isinstance(payload, dict):
        message = payload.get("error") or payload.get("message")
        if isinstance(message, str):
            return message
    return f"Gusto returned HTTP {response.status_code}"
