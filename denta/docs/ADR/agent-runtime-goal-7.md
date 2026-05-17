# ADR: Goal 7 Read-Only Agent Runtime

## Status
Accepted

## Context
Goal 7 needs a read-only LangGraph agent that streams trace events and refuses to produce numerical
answers without a SQL result. Goal 9 will add interrupts for writes, so the graph and persistence
boundary need to be compatible with HITL now.

## References
Retrieval date: 2026-05-17.

- LangGraph persistence docs: `https://docs.langchain.com/oss/python/langgraph/persistence`.
  The docs state that LangGraph persists state as checkpoints organized into threads, and that
  Postgres checkpointers are available through `langgraph-checkpoint-postgres` with
  `PostgresSaver` and `AsyncPostgresSaver`.
- LangGraph interrupt docs: `https://docs.langchain.com/oss/python/langgraph/interrupts`.
  The docs state that `interrupt()` pauses graph execution, requires a checkpointer and thread ID,
  and resumes by invoking the graph with `Command(resume=...)`.
- Pydantic AI tools docs: `https://pydantic.dev/docs/ai/tools-toolsets/tools`.
  The docs show `@agent.tool` as the normal decorator when a tool needs `RunContext` dependencies.
- Sarvam chat docs: `https://docs.sarvam.ai/api-reference-docs/chat/chat-completions` and
  `https://docs.sarvam.ai/api-reference-docs/getting-started/models/sarvam-105b`. Sarvam documents
  `sarvam-105b` for reasoning workflows and chat completions with streaming/tool-call examples.

## Decision
Implement Goal 7 as a LangGraph `StateGraph` with Pydantic state and explicit nodes:
`router -> planner -> retriever -> sql_drafter -> sql_validator -> sql_executor -> chart_builder ->
summarizer`. The current implementation uses a deterministic semantic planner for repeatable CI and
SQL-backed answers, while keeping the production LLM boundary Sarvam-only for later model calls.

Install `langgraph-checkpoint-postgres` and expose an `AsyncPostgresSaver` factory without running
`setup()` at app boot. Keep Pydantic AI tools as typed tool definitions with `RunContext` so Goal 8
and Goal 9 can reuse the same tool contract.

## Consequences
The agent can already prove that every numerical answer is backed by a `sql_executor` event. The
same graph shape can add Sarvam planner calls and HITL write interrupts without changing the API or
frontend stream contract.
