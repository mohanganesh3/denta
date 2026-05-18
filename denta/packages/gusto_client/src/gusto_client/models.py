from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class GustoBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="allow")


class GustoEmployee(GustoBase):
    uuid: str
    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    onboarded: bool | None = None


class GustoPaySchedule(GustoBase):
    uuid: str
    frequency: str | None = None
    anchor_pay_date: str | None = None
    anchor_end_of_pay_period: str | None = None


class GustoCompensation(GustoBase):
    uuid: str
    employee_uuid: str | None = Field(default=None, alias="employee_uuid")
    rate: str | None = None
    payment_unit: str | None = None
    flsa_status: str | None = None
    version: str | None = None


class GustoPayroll(GustoBase):
    payroll_uuid: str | None = Field(default=None, alias="payroll_uuid")
    pay_period: dict[str, object] | None = None
    totals: dict[str, object] | None = None


class GustoPayrollPreview(BaseModel):
    configured: bool
    employees: list[GustoEmployee]
    pay_schedules: list[GustoPaySchedule]
    honest_dialog: str
