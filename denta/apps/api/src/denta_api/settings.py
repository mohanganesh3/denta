from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./denta.local.db"
    agent_read_database_url: str | None = None
    jwt_secret: str = "local-development-secret-change-before-use"
    sarvam_api_key: str | None = None
    sarvam_stt_ws_url: str = "wss://api.sarvam.ai/v1/stt/stream"
    sarvam_tts_ws_url: str = "wss://api.sarvam.ai/v1/tts/stream"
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
