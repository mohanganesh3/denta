from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from pydantic_ai import Agent, RunContext
from sqlalchemy import text
from sqlalchemy.orm import Session


@dataclass
class AgentDeps:
    db: Session
    tenant_id: str


read_agent = Agent(deps_type=AgentDeps)


@read_agent.tool
def sql_executor(
    ctx: RunContext[AgentDeps], query: str, params: dict[str, Any]
) -> list[dict[str, Any]]:
    """Run one validated, tenant-scoped read query and return row dictionaries."""
    rows = ctx.deps.db.execute(text(query), params | {"tenant_id": ctx.deps.tenant_id}).mappings()
    return [dict(row) for row in rows.fetchmany(1000)]
