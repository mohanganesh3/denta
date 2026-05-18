# ADR: V2 Goal 10 ReportingAgent and QBO Posting Gate

## Status
Accepted for implementation; live QBO posting remains blocked until sandbox credentials are present

## Context
V2 Goal 10 requires accountant-ready daysheets, a month-close packet, and QuickBooks journal-entry
posting through HITL. The existing QuickBooks client from Goal 5 is wired for OAuth refresh,
minorversion 75, balanced journal entry payloads, and idempotent `requestid` posting, but the local
environment still lacks `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REFRESH_TOKEN`, and
`QBO_REALM_ID`.

## Decision
Add a Pydantic AI `ReportingAgent` with typed tools:

- `daysheet_generate`
- `month_close_build`
- `qbo_journalentry_create`

The production path binds to Sarvam through the OpenAI-compatible Sarvam endpoint when
`AGENT_LIVE_SARVAM=true` and `SARVAM_API_KEY` is configured. The local harness uses a deterministic
`FunctionModel` only to exercise the same typed tool calls and output models during CI.

The FastAPI route `/api/reports/month-close/propose` builds the packet from `ledger_entries` joined
to procedures, appointments, operatories, and locations. It then creates an `AgentRun` in
`interrupted` state and an `AgentInterrupt` whose approval payload has action
`qbo_journalentry_create`. Casbin requires `qbo_journal_entries:post` before the interrupt is
created or resumed.

Resume uses the existing HITL endpoint. If QBO credentials are absent, the executor returns HTTP
409 before creating any `qbo_journal_entry_posts` row. If credentials are present, the executor
refreshes the QBO token, posts each journal entry through `QuickBooksJournalEntryPoster`, stores the
external IDs, and relies on the existing unique `tenant_id + realm_id + request_id` constraint for
idempotency.

## Consequences
The reporting workflow is honest: it produces a source-backed, balanced packet and proves the HITL
pause, while refusing to imply that a live QBO write happened without sandbox credentials. Dropping
the four QBO environment values into `.env` enables the same approval path to perform the live
posting without changing browser code.
