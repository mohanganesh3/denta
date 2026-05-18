# ADR: V2 Goal 9 SchedulingAgent and HITL Booking

## Status
Accepted

## Context
Goal 9 needs Sara's Huddle flow to find a real appointment slot, score recall patients, propose an
appointment booking, pause for HITL approval, and write the approved booking idempotently. The
operator also required the chatbot and agent code to avoid regex routing and static conversation
trees in production paths.

## Decision
Add a `SchedulingAgent` in `packages/agent/src/denta_agent/scheduling.py` as a Pydantic AI subagent.
It exposes strongly typed tools:

- `od_appointment_slots_find`
- `od_recall_score_batch`
- `od_appointment_create`

Production runs bind the subagent to Sarvam through the OpenAI-compatible Sarvam endpoint when
`AGENT_LIVE_SARVAM=true` and `SARVAM_API_KEY` is configured. CI and local tests use a deterministic
`FunctionModel` that still exercises the same typed tool calls and output schema.

Expose `POST /api/scheduling/propose` as the Huddle scheduling boundary. It resolves the user's
tenant-scoped agent thread, runs SchedulingAgent, checks Casbin permission `appointments:book`,
creates an `agent_runs.status='interrupted'` row, stores an `agent_interrupts` approval payload,
and returns the LangGraph interrupt value to the browser.

Resume uses the existing `/api/agent/interrupts/{id}/resume` endpoint. The appointment executor
writes to the local Open Dental appointment mirror with `confirmation_method='agent:<key>'`. The key
is derived from tenant, slot, patient, and start time. Replaying the same approved proposal returns
the existing appointment and records `idempotent=true` instead of inserting another row.

## Verification
Retrieval date: 2026-05-18.

- Full unit/API/browser gates passed: `uv run pytest`, `pnpm test`, `pnpm e2e`, `pnpm build`,
  `make eval`, `scripts/audit.sh`, `pnpm antislop`, `pnpm scan:secrets`, and Alembic upgrade.
- Live browser run logged in as `owner@north-park-dental.test`, opened `/huddle`, clicked
  `Fill 2:15`, verified the HITL approval card showed all three typed tools, approved the booking,
  and saved trace evidence under `docs/test-evidence/v2-goal-9/`.
- SQLite verification proved strict idempotency: repeated approval kept the agent-booked appointment
  count unchanged at one row and returned `idempotent=true`.

## Consequences
The Huddle View can now trigger the scheduling agent without browser-side intent routing. Every
appointment mutation pauses before write, resumes through Casbin, writes an audit row, and dedupes
approved retries by idempotency key.
