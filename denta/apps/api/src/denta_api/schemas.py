from pydantic import BaseModel

KpiValue = int | float | str | dict[str, int | float]


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeResponse(BaseModel):
    id: str
    tenant_id: str
    email: str
    full_name: str
    roles: list[str]


class MessageResponse(BaseModel):
    detail: str


class KpiDatum(BaseModel):
    value: KpiValue
    target: str
    delta_vs_prior_period: float | None
    last_updated: str
    source_query: str


class KpiSummaryResponse(BaseModel):
    range: str
    kpis: dict[str, KpiDatum]


class ProviderScorecard(BaseModel):
    provider_id: str
    full_name: str
    provider_type: str
    production_cents: int
    visits: int
    production_per_visit_cents: float
    production_per_hour_cents: float
    target_cents_per_hour: int


class ProviderScorecardResponse(BaseModel):
    range: str
    providers: list[ProviderScorecard]


class DashboardTrendPoint(BaseModel):
    date: str
    production_cents: int
    target_cents: int
    source_query: str


class DashboardScheduleGap(BaseModel):
    starts_at: str
    operatory: str
    duration_min: int
    kind: str
    source_query: str


class DashboardWeekDay(BaseModel):
    date: str
    label: str
    production_cents: int
    target_cents: int
    source_query: str


class DashboardContextResponse(BaseModel):
    date: str
    patient_count: int
    new_patient_count: int
    no_show_count: int
    production_scheduled_cents: int
    production_goal_cents: int
    trend: list[DashboardTrendPoint]
    schedule_gaps: list[DashboardScheduleGap]
    week: list[DashboardWeekDay]


class OpenDentalAppointmentsResponse(BaseModel):
    practice_id: str
    date: str
    source_system: str = "opendental"
    fetched_at: str
    connection_banner: str | None = None
    appointments: list[dict[str, object]]


class OpenDentalWebhookRequest(BaseModel):
    watch_table: str
    payload: dict[str, object]


class PayrollPreviewEmployee(BaseModel):
    uuid: str
    name: str
    email: str | None


class PayrollPreviewResponse(BaseModel):
    configured: bool
    honest_dialog: str
    employees: list[PayrollPreviewEmployee]
    pay_schedules: list[dict[str, object]]


class SurfaceMoneyMetric(BaseModel):
    value_cents: int
    source_system: str
    source_query: str
    source_refs: list[str]


class HuddleRecallCandidate(BaseModel):
    patient_ref: str
    due_date: str | None
    likely_to_book: float
    estimated_value_cents: int
    source_ref: str


class HuddleAppointmentRow(BaseModel):
    appointment_ref: str
    patient_ref: str
    provider_ref: str
    operatory_ref: str
    starts_at: str | None
    status: str
    source_ref: str


class HuddleSurfaceResponse(BaseModel):
    practice_id: str
    date: str
    source_system: str = "opendental"
    fetched_at: str
    connection_banner: str | None = None
    production: SurfaceMoneyMetric
    collections: SurfaceMoneyMetric
    production_goal: SurfaceMoneyMetric
    gap_to_goal_cents: int
    recall_candidates: list[HuddleRecallCandidate]
    today: list[HuddleAppointmentRow]


class AgentStreamRequest(BaseModel):
    message: str
    thread_id: str | None = None


class AgentMutationRequest(BaseModel):
    message: str
    thread_id: str | None = None


class ApprovalResumeRequest(BaseModel):
    decision: str
