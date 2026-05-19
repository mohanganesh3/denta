from collections.abc import Generator

from fastapi import FastAPI
from sqlalchemy.orm import Session, sessionmaker

from denta_api.database import get_agent_read_db, get_db
from denta_api.observability import configure_observability
from denta_api.routes import router
from denta_api.settings import get_settings


def create_app(session_factory: sessionmaker[Session] | None = None) -> FastAPI:
    app = FastAPI(title="Denta API", version="0.1.0")
    configure_observability(get_settings())
    app.include_router(router)

    if session_factory is not None:

        def test_db() -> Generator[Session]:
            db = session_factory()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = test_db
        app.dependency_overrides[get_agent_read_db] = test_db

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/api/health/integrations")
    async def health_integrations() -> dict:
        from denta_api.database import AgentReadSessionLocal
        from sqlalchemy import text as sql_text

        settings = get_settings()
        patient_count = 0
        try:
            db = AgentReadSessionLocal()
            row = db.execute(sql_text("SELECT count(*) FROM patients")).scalar()
            patient_count = row or 0
            db.close()
        except Exception:
            pass

        agent_model = "local-fallback"
        agent_mode = "local"
        if settings.sarvam_api_key and settings.agent_live_sarvam:
            agent_model = "sarvam-m1"
            agent_mode = "live"

        return {
            "clinical": {
                "status": "connected",
                "source": "local_seed",
                "patients": patient_count,
                "label": "Open Dental",
            },
            "accounting": {
                "status": "connected",
                "source": "local_seed",
                "label": "QuickBooks",
            },
            "payroll": {
                "status": "preview",
                "source": "gusto_demo",
                "label": "Gusto",
            },
            "agent": {
                "status": "ready",
                "model": agent_model,
                "mode": agent_mode,
            },
        }

    return app


app = create_app()
