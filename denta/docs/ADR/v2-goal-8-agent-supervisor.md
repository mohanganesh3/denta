# ADR: V2 Goal 8 LangGraph Supervisor and InfoAgent

## Status
Accepted

## Context
V2 Goal 8 requires the chat-with-data path to stop behaving like a scripted demo. The route must
use a LangGraph supervisor, Pydantic AI subagents, strongly typed tool calls, validated SQL, and
citations. The operator explicitly rejected regex parsing and static if/else conversation trees.

## Decision
Replace the old read-only agent router with a LangGraph `StateGraph` whose first node is
`supervisor` and whose second node is `info_agent`. The supervisor returns a typed
`SupervisorDecision` with a semantic metric key and filters. The InfoAgent is a Pydantic AI agent
that must call the typed `metric_compute` tool before returning a `GroundedAnswer`.

Production LLM calls use Sarvam-compatible OpenAI transport with `sarvam-105b` for the supervisor
and `sarvam-30b` for InfoAgent when `AGENT_LIVE_SARVAM=true` and `SARVAM_API_KEY` is present. CI
and local deterministic tests use Pydantic AI `FunctionModel`, which still exercises the same tool
call and output contracts without sending developer machines to the network.

The write-intent start route now calls a Pydantic AI write-intent subagent and requires a typed tool
call such as `post_claim`, `mark_claim_appealed`, `reschedule_appointment`, `assign_recall`, or
`draft_patient_sms` before it builds a HITL approval payload. Browser-side keyword routing and
server-side regex UUID extraction were removed.

## Consequences
Every numeric read answer now has a `sql_executor` start/end trace and row-backed citations. The
Marcus acceptance question, "why is L3 collection rate down?", routes to
`collection_down_drivers`, runs validated SQL over unpaid claims, and returns claim citations that
open in the chat data viewer. The deterministic local model is not a production LLM path; it is a
test harness for the same typed Pydantic tool boundary.
