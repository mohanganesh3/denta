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
