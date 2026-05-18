from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./denta.local.db"
    agent_read_database_url: str | None = None
    jwt_secret: str = "local-development-secret-change-before-use"
    agent_live_sarvam: bool = False
    sarvam_api_key: str | None = None
    sarvam_stt_ws_url: str = "wss://api.sarvam.ai/v1/stt/stream"
    sarvam_tts_ws_url: str = "wss://api.sarvam.ai/v1/tts/stream"
    opendental_base_url: str = "https://api.opendental.com/api/v1"
    opendental_developer_key: str | None = None
    opendental_customer_key: str | None = None
    opendental_min_interval_seconds: float = 5.0
    opendental_appointment_ttl_seconds: int = 60
    opendental_patient_ttl_seconds: int = 86400
    opendental_claim_ttl_seconds: int = 300
    qbo_base_url: str = "https://sandbox-quickbooks.api.intuit.com"
    qbo_auth_url: str = "https://appcenter.intuit.com/connect/oauth2"
    qbo_token_url: str = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer"
    qbo_client_id: str | None = None
    qbo_client_secret: str | None = None
    qbo_refresh_token: str | None = None
    qbo_realm_id: str | None = None
    qbo_redirect_uri: str = "http://localhost:3000/api/auth/intuit/callback"
    qbo_minor_version: int = 75
    gusto_base_url: str = "https://api.gusto-demo.com"
    gusto_company_uuid: str | None = None
    gusto_access_token: str | None = None
    gusto_api_version: str = "2025-06-15"
    logfire_token: str | None = None
    observability_environment: str = "local"
    observability_enabled: bool = True
    access_token_minutes: int = 15
    refresh_token_days: int = 14

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


def sync_database_url(url: str) -> str:
    if url.startswith("postgresql+asyncpg://"):
        return url.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)
    return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
