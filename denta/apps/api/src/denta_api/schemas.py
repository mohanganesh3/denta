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
    estimated_production_cents: int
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


class WorkbenchProvider(BaseModel):
    id: str
    name: str
    type: str


class WorkbenchOperatory(BaseModel):
    id: str
    name: str


class ScheduleAppointmentRow(BaseModel):
    id: str
    patient_id: str
    patient_name: str
    provider_id: str
    provider_name: str
    provider_type: str
    operatory_id: str
    operatory: str
    starts_at: str
    ends_at: str
    status: str
    cdt_codes: list[str]
    production_cents: int
    source_query: str


class ScheduleGapRow(BaseModel):
    id: str
    operatory_id: str
    operatory: str
    starts_at: str
    ends_at: str
    duration_min: int
    kind: str
    estimated_production_cents: int
    source_query: str


class ScheduleWorkbenchResponse(BaseModel):
    date: str
    operatories: list[WorkbenchOperatory]
    providers: list[WorkbenchProvider]
    appointments: list[ScheduleAppointmentRow]
    gaps: list[ScheduleGapRow]
    source_query: str


class PatientWorkbenchRow(BaseModel):
    id: str
    patient_name: str
    age: int | None
    status: str
    last_visit: str | None
    next_appointment: str | None
    next_recall: str | None
    provider: str | None
    insurance: str | None
    recall_status: str
    balance_cents: int
    completed_visit_count: int
    open_claim_count: int
    unscheduled_treatment_cents: int
    source_query: str


class PatientWorkbenchResponse(BaseModel):
    patients: list[PatientWorkbenchRow]
    total: int
    limit: int
    offset: int
    source_query: str


class ClaimWorkbenchLineItem(BaseModel):
    procedure_id: str
    cdt_code: str
    tooth: str | None
    surface: str | None
    billed_cents: int
    paid_cents: int


class ClaimWorkbenchRow(BaseModel):
    id: str
    claim_number: str
    patient_name: str
    provider: str | None
    carrier: str | None
    amount_cents: int
    paid_cents: int
    status: str
    age_days: int | None
    line_count: int
    line_items: list[ClaimWorkbenchLineItem]
    source_query: str


class ClaimWorkbenchResponse(BaseModel):
    claims: list[ClaimWorkbenchRow]
    source_query: str


class RecallScoreFactor(BaseModel):
    label: str
    value: str
    source: str


class RecallWorkbenchRow(BaseModel):
    id: str
    patient_id: str
    patient_name: str
    due_at: str
    last_visit: str | None
    value_cents: int
    score: float
    confidence: str
    last_touch_days: int
    insurance: str | None
    status: str
    factors: list[RecallScoreFactor]
    source_query: str


class RecallWorkbenchResponse(BaseModel):
    recalls: list[RecallWorkbenchRow]
    source_query: str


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
    current_page: str | None = None


class AgentMutationRequest(BaseModel):
    message: str
    thread_id: str | None = None


class ApprovalResumeRequest(BaseModel):
    decision: str
