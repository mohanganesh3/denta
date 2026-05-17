# ADR: Goal 8 Text-to-SQL Hardening

## Status
Accepted

## Context
The Goal 7 agent already answers with SQL, but Goal 8 requires a semantic allow-list, AST
validation, adversarial rejection tests, and a dedicated Postgres read role.

## References
Retrieval date: 2026-05-17.

- SQLGlot API docs: `https://sqlglot.com/sqlglot.html`. SQLGlot documents parsing queries into
  expression trees, and recommends dialect-specific parsing when the target engine is known.
- LangGraph persistence docs: `https://docs.langchain.com/oss/python/langgraph/persistence`.
  The graph state is thread-scoped and checkpointed at super-step boundaries, so the validator must
  be a deterministic node before execution.

## Decision
Keep a checked-in semantic layer at `packages/agent/semantic_layer.yaml` listing allowed tables,
metric grains, dimensions, approved joins, and execution limits. Validate generated SQL by parsing
with SQLGlot, rejecting multi-statement text, writes, DDL, unlisted tables, unsafe functions,
implicit or tautological joins, missing tenant scope, and excessive joins.

Add Alembic revision `0002_goal_8` to create `agent_read` as a Postgres login role and grant SELECT
only on semantic-layer tables. Runtime tests still use SQLite, but the FastAPI dependency boundary
now separates normal write sessions from the agent read session.

## Consequences
Prompt injection and out-of-scope schema attempts fail before the database sees the query. The role
boundary means a production deployment can enforce read-only behavior even if an upstream planner
emits a dangerous statement.
