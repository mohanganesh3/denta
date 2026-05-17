from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from denta_api.settings import get_settings, sync_database_url


def make_session_factory(database_url: str | None = None) -> sessionmaker[Session]:
    url = sync_database_url(database_url or get_settings().database_url)
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    engine = create_engine(url, connect_args=connect_args, pool_pre_ping=True)
    return sessionmaker(bind=engine, autocommit=False, autoflush=False)


def make_agent_read_session_factory(database_url: str | None = None) -> sessionmaker[Session]:
    settings = get_settings()
    url = database_url or settings.agent_read_database_url or settings.database_url
    return make_session_factory(url)


SessionLocal = make_session_factory()
AgentReadSessionLocal = make_agent_read_session_factory()


def get_db() -> Generator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_agent_read_db() -> Generator[Session]:
    db = AgentReadSessionLocal()
    try:
        yield db
    finally:
        db.close()
