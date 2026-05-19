# Agent Status - Sarvam Live Rebuild

Last updated: 2026-05-19

## Current Result: IN PROGRESS

- Sarvam live mode: enabled for the local API run with `AGENT_LIVE_SARVAM=true`.
- LLM routing: Sarvam 105B is used when the server has a key and live mode is enabled.
- Answering model: Sarvam 30B is used for the InfoAgent path when live mode is enabled.
- Grounding guardrail: active. Empty, uncited, internal-tool, or poorly grounded model answers are replaced with deterministic semantic-layer answers from the database.
- SSE stream: fixed to serialize Pydantic events with JSON-safe values.
- Tool transparency: SQL tool start/end events are preserved; provider-side malformed tool artifacts are hidden after the semantic fallback has produced the verified answer.
- HITL write path: existing interrupt/resume flow remains wired through `/api/agent/actions/start` and `/api/agent/interrupts/{id}/resume`.
- Browser voice path: copilot mic now streams browser PCM through the server-side Saaras proxy, sends the transcript into the grounded agent stream, and hands the answer to the Bulbul TTS proxy without exposing provider credentials.

## Live Prompts Verified

- `What is my production today?` -> `Production today is $7,817 across 27 procedures and 21 appointments.` Citation: appointments, `2026-05-22`.
- `Show me unpaid claims older than 60 days` -> 10 unpaid claims over 60 days, $14,390 total, cited claim rows.
- `Show me denied claims` -> 4 Delta Dental denied claims, $6,800 total, 60-64 days old, cited claim rows.
- `Which hygienist has the best collection rate on Dr. Patel's patients?` -> grounded caveat that paid collections are not attached yet; names Avery Stone RDH with billed value and citation.

## Verification

- `pnpm --filter @denta/web lint` passed.
- Focused agent runtime checks passed for today production, patient count, collection-drop citations, and hygienist multi-hop.
- Full local agent runtime/component suite passed: 14 tests.
- API agent/voice regression passed: 11 tests.
- Preview agent/API checks passed: 6 tests.
- `pnpm antislop` passed after honest-preview phrasing was corrected.
- `pnpm scan:secrets` passed.
- `pnpm --filter @denta/web lint` passed after the copilot prompt copy update.
- Seed regression passed after moving the demo denied claims to Delta Dental 60+ days: `uv run pytest data/seed/tests/test_dentalgen.py -q`.
- Reports/scheduling API regression passed after adding P&L, AR aging, provider-compensation summaries, patient pagination, and claim line items: `uv run pytest apps/api/tests/test_reports.py apps/api/tests/test_scheduling.py -q`.
- Browser verification passed for settings, patient filters/detail, claims line items, and reports tabs; screenshots are under `docs/test-evidence/ui-audit/`.
- Sarvam voice proxy checks passed: `uv run pytest apps/api/tests/test_voice.py -q`.
- Copilot voice UI regression passed: `pnpm --filter @denta/web e2e -- e2e/copilot-panel.spec.ts`.
- Outbound voice HITL regression passed after aligning the test with current product copy: `pnpm --filter @denta/web e2e -- e2e/voice.spec.ts`.
- Preview pages were rechecked after the copilot hydration fix; no browser console errors were emitted for `/inventory` and `/payroll`.

## Not Yet Complete

- Full 30-scenario browser verification is not complete.
- Full 152-test QA sweep is not complete.
- Full `make eval`, `pnpm antislop`, `pnpm scan:secrets`, and `make demo` have not been rerun in this pass.
- The codebase still contains redirected legacy shell files for `/workspace`, `/huddle`, `/ops`, and `/chat`, but their pages redirect to `/dashboard`.
- The runtime still keeps deterministic local `FunctionModel` fallbacks for no-key development; the live local API run uses Sarvam when the server key and `AGENT_LIVE_SARVAM=true` are present.
