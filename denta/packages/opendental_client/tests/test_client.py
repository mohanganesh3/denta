from __future__ import annotations

import json

import httpx
import pytest
from opendental_client import OpenDentalClient, OpenDentalCredentials


class StaticTransport(httpx.AsyncBaseTransport):
    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        offset = int(request.url.params.get("Offset", "0"))
        if request.method == "GET" and request.url.path.endswith("/appointments"):
            size = 100 if offset == 0 else 1
            start = offset + 1
            rows = [
                {
                    "AptNum": apt_num,
                    "PatNum": 2000 + apt_num,
                    "ProvNum": 7,
                    "Op": 2,
                    "AptStatus": "Scheduled",
                    "AptDateTime": "2026-05-19T14:15:00",
                    "Pattern": "XXXXXXXXXXXX",
                }
                for apt_num in range(start, start + size)
            ]
            return json_response(request, rows)
        if request.method == "GET" and request.url.path.endswith("/appointments/Slots"):
            return json_response(
                request,
                [
                    {
                        "DateTimeStart": "2026-05-19T14:15:00",
                        "DateTimeEnd": "2026-05-19T15:15:00",
                        "OperatoryNum": 2,
                        "ProvNum": 7,
                    }
                ],
            )
        if request.method == "POST" and request.url.path.endswith("/subscriptions"):
            body = json.loads(request.content.decode())
            return json_response(request, {"SubscriptionNum": 12, **body})
        return httpx.Response(status_code=404, request=request)


def json_response(request: httpx.Request, payload: object) -> httpx.Response:
    return httpx.Response(
        status_code=200,
        content=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        request=request,
    )


def client_for(transport: StaticTransport) -> OpenDentalClient:
    return OpenDentalClient(
        base_url="https://unit.test/api/v1",
        credentials=OpenDentalCredentials(developer_key="dev-key", customer_key="cust-key"),
        client=httpx.AsyncClient(transport=transport),
        min_interval_seconds=0,
    )


@pytest.mark.asyncio
async def test_appointment_listing_paginates_and_sends_od_header() -> None:
    transport = StaticTransport()
    async with client_for(transport) as client:
        appointments = await client.list_appointments(dateStart="2026-05-19")

    assert len(appointments) == 101
    assert appointments[100].apt_num == 101
    assert len([request for request in transport.requests if request.method == "GET"]) == 2
    assert transport.requests[0].headers["Authorization"] == "ODFHIR dev-key/cust-key"
    assert transport.requests[0].url.params["Limit"] == "100"
    assert transport.requests[1].url.params["Offset"] == "100"


@pytest.mark.asyncio
async def test_slots_and_subscription_payloads_are_typed() -> None:
    transport = StaticTransport()
    async with client_for(transport) as client:
        slots = await client.appointment_slots(date="2026-05-19", ProvNum=7)
        subscription = await client.register_appointments_subscription(
            "https://denta.test/api/practices/current/opendental/webhook"
        )

    post_request = next(request for request in transport.requests if request.method == "POST")
    body = json.loads(post_request.content.decode())
    assert slots[0].date_time_start == "2026-05-19T14:15:00"
    assert subscription.subscription_num == 12
    assert body["WatchTable"] == "Appointment"
    assert body["EndPointUrl"].endswith("/opendental/webhook")
