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

    return app


app = create_app()
