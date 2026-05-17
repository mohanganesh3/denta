from __future__ import annotations

from collections.abc import AsyncIterator

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver


def postgres_checkpointer(connection_string: str) -> AsyncIterator[AsyncPostgresSaver]:
    return AsyncPostgresSaver.from_conn_string(connection_string)
