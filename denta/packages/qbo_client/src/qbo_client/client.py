from __future__ import annotations

import base64
from collections.abc import Mapping
from urllib.parse import urlencode

import httpx

from qbo_client.models import (
    QboJournalEntry,
    QboJournalEntryCreate,
    QboOAuthConfig,
    QboReportResponse,
    QboTokenResponse,
)


class QuickBooksError(Exception):
    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class QuickBooksOAuthClient:
    def __init__(
        self,
        *,
        config: QboOAuthConfig,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.config = config
        self._client = client
        self._owns_client = client is None

    async def __aenter__(self) -> QuickBooksOAuthClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=30.0)
        return self

    async def __aexit__(self, exc_type: object, exc: object, traceback: object) -> None:
        if self._owns_client and self._client is not None:
            await self._client.aclose()
        self._client = None

    def authorization_url(self, state: str) -> str:
        query = urlencode(
            {
                "client_id": self.config.client_id,
                "redirect_uri": self.config.redirect_uri,
                "response_type": "code",
                "scope": self.config.scope,
                "state": state,
            }
        )
        return f"{self.config.auth_url}?{query}"

    async def exchange_code(self, code: str) -> QboTokenResponse:
        return await self._token_request({"grant_type": "authorization_code", "code": code})

    async def refresh_access_token(self, refresh_token: str) -> QboTokenResponse:
        return await self._token_request(
            {"grant_type": "refresh_token", "refresh_token": refresh_token}
        )

    async def _token_request(self, form: Mapping[str, str]) -> QboTokenResponse:
        client = self._client
        if client is None:
            raise QuickBooksError(
                "QuickBooks OAuth client must be used as an async context manager"
            )
        response = await client.post(
            self.config.token_url,
            data=dict(form),
            headers={
                "Authorization": self._basic_auth_header(),
                "Accept": "application/json",
                "Content-Type": "application/x-www-form-urlencoded",
            },
        )
        if response.status_code >= 400:
            raise QuickBooksError(error_message(response), status_code=response.status_code)
        return QboTokenResponse.model_validate(response.json())

    def _basic_auth_header(self) -> str:
        raw = f"{self.config.client_id}:{self.config.client_secret.get_secret_value()}"
        encoded = base64.b64encode(raw.encode()).decode()
        return f"Basic {encoded}"


class QuickBooksClient:
    def __init__(
        self,
        *,
        base_url: str,
        realm_id: str,
        access_token: str,
        minor_version: int = 75,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.realm_id = realm_id
        self.access_token = access_token
        self.minor_version = minor_version
        self._client = client
        self._owns_client = client is None

    async def __aenter__(self) -> QuickBooksClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=30.0)
        return self

    async def __aexit__(self, exc_type: object, exc: object, traceback: object) -> None:
        if self._owns_client and self._client is not None:
            await self._client.aclose()
        self._client = None

    async def create_journal_entry(
        self,
        entry: QboJournalEntryCreate,
        *,
        request_id: str,
    ) -> QboJournalEntry:
        payload = await self._request(
            "POST",
            "/journalentry",
            params={"requestid": request_id},
            json_body=entry.model_dump(by_alias=True, exclude_none=True, mode="json"),
        )
        if not isinstance(payload, dict):
            raise QuickBooksError("QuickBooks journal entry response was not an object")
        entity = payload.get("JournalEntry", payload)
        return QboJournalEntry.model_validate(entity)

    async def report(self, report_name: str, params: Mapping[str, str]) -> QboReportResponse:
        payload = await self._request("GET", f"/reports/{report_name}", params=params)
        return QboReportResponse.model_validate(payload)

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: Mapping[str, str] | None = None,
        json_body: Mapping[str, object] | None = None,
    ) -> object:
        client = self._client
        if client is None:
            raise QuickBooksError("QuickBooks client must be used as an async context manager")
        query: dict[str, str | int] = {"minorversion": self.minor_version}
        query.update(dict(params or {}))
        response = await client.request(
            method,
            f"{self.base_url}/v3/company/{self.realm_id}{path}",
            params=query,
            json=json_body,
            headers={
                "Authorization": f"Bearer {self.access_token}",
                "Accept": "application/json",
                "Content-Type": "application/json",
            },
        )
        if response.status_code >= 400:
            raise QuickBooksError(error_message(response), status_code=response.status_code)
        if not response.content:
            return {}
        return response.json()


def error_message(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        return response.text or f"QuickBooks returned HTTP {response.status_code}"
    if isinstance(payload, dict):
        fault = payload.get("Fault")
        if isinstance(fault, dict):
            errors = fault.get("Error")
            if isinstance(errors, list) and errors:
                first = errors[0]
                if isinstance(first, dict):
                    detail = first.get("Detail") or first.get("Message")
                    if isinstance(detail, str):
                        return detail
        message = payload.get("error_description") or payload.get("error")
        if isinstance(message, str):
            return message
    return f"QuickBooks returned HTTP {response.status_code}"
