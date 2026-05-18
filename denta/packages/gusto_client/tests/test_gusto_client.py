from __future__ import annotations

import json

import httpx
import pytest
from gusto_client import GustoClient


class StaticTransport(httpx.AsyncBaseTransport):
    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if request.url.path.endswith("/employees"):
            return json_response(
                request,
                [
                    {
                        "uuid": "emp-1",
                        "first_name": "Priya",
                        "last_name": "Patel",
                        "email": "priya@example.test",
                        "onboarded": True,
                    }
                ],
            )
        if request.url.path.endswith("/pay_schedules"):
            return json_response(
                request,
                [
                    {
                        "uuid": "sched-1",
                        "frequency": "Every week",
                        "anchor_pay_date": "2026-05-22",
                    }
                ],
            )
        return httpx.Response(status_code=404, request=request)


def json_response(request: httpx.Request, payload: object) -> httpx.Response:
    return httpx.Response(
        status_code=200,
        content=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        request=request,
    )


@pytest.mark.asyncio
async def test_gusto_demo_reads_use_bearer_and_api_version() -> None:
    transport = StaticTransport()
    async with GustoClient(
        base_url="https://api.gusto-demo.com",
        company_uuid="company-1",
        access_token="gusto-access",
        api_version="2025-06-15",
        client=httpx.AsyncClient(transport=transport),
    ) as gusto:
        employees = await gusto.list_employees()
        schedules = await gusto.list_pay_schedules()

    assert employees[0].first_name == "Priya"
    assert schedules[0].frequency == "Every week"
    assert transport.requests[0].headers["Authorization"] == "Bearer gusto-access"
    assert transport.requests[0].headers["X-Gusto-API-Version"] == "2025-06-15"
