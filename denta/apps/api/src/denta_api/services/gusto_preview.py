from __future__ import annotations

from denta_api.schemas import PayrollPreviewEmployee, PayrollPreviewResponse
from denta_api.settings import Settings
from gusto_client import GustoClient, GustoError

PAYROLL_PREVIEW_FALLBACK = (
    "I don't have Gusto demo credentials wired up yet - here's what I CAN do: build the dental "
    "payroll preview shape from Open Dental hours, keep payroll posting gated, and export approved "
    "totals to a QBO JournalEntry once accounting is connected."
)

PAYROLL_PREVIEW_WITH_DEMO = (
    "I've built the dental-specific payroll preview using your real Gusto demo data. Posting "
    "actual payroll requires Gusto's Partnerships approval - I can export this to a QBO "
    "JournalEntry instead so your books are right."
)


class GustoPreviewService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def payroll_preview(self) -> PayrollPreviewResponse:
        if not self.settings.gusto_company_uuid or not self.settings.gusto_access_token:
            return PayrollPreviewResponse(
                configured=False,
                honest_dialog=PAYROLL_PREVIEW_FALLBACK,
                employees=[],
                pay_schedules=[],
            )
        try:
            async with self.build_client() as client:
                employees = await client.list_employees()
                schedules = await client.list_pay_schedules()
        except GustoError:
            return PayrollPreviewResponse(
                configured=False,
                honest_dialog=PAYROLL_PREVIEW_FALLBACK,
                employees=[],
                pay_schedules=[],
            )
        return PayrollPreviewResponse(
            configured=True,
            honest_dialog=PAYROLL_PREVIEW_WITH_DEMO,
            employees=[
                PayrollPreviewEmployee(
                    uuid=employee.uuid,
                    name=" ".join(
                        part for part in (employee.first_name, employee.last_name) if part
                    ),
                    email=employee.email,
                )
                for employee in employees
            ],
            pay_schedules=[
                schedule.model_dump(exclude_none=True, mode="json") for schedule in schedules
            ],
        )

    def build_client(self) -> GustoClient:
        if not self.settings.gusto_company_uuid or not self.settings.gusto_access_token:
            raise GustoError("Gusto demo credentials are not configured")
        return GustoClient(
            base_url=self.settings.gusto_base_url,
            company_uuid=self.settings.gusto_company_uuid,
            access_token=self.settings.gusto_access_token,
            api_version=self.settings.gusto_api_version,
        )
