# ADR: V2 Goal 11 VoiceAgent Outbound Recall Flow

## Status
Accepted

## Context
Goal 11 requires Priya's recall block workflow: recorded outbound call, operator takeover,
hand-back, transcript persistence, HITL booking, and a complete audit trail. The earlier voice page
proved Sarvam STT/TTS proxying and timing states, but it did not run the outbound scheduling
workflow or persist call state.

## Decision
Add a Pydantic AI `VoiceAgent` with strongly typed tools:

- `recall_score_batch`
- `call_start`
- `call_takeover`
- `call_transcript_get`
- `schedule_book`

Production binds the agent to Sarvam through the OpenAI-compatible endpoint when
`AGENT_LIVE_SARVAM=true` and `SARVAM_API_KEY` is configured. Local tests use a deterministic
`FunctionModel` only as a harness for the same typed tool calls and output schemas.

Add `voice_calls` and `voice_transcripts` tables. `voice_calls.current_state` stores the graph-like
state transition and tool trace for the active call. `voice_transcripts` stores speaker, text,
turn index, start timestamp, and STT confidence for each utterance. Operator takeover writes an
`audit_log` row with action `call_takeover`.

Expose FastAPI routes:

- `POST /api/voice/outbound/start`
- `POST /api/voice/outbound/{call_id}/takeover`
- `POST /api/voice/outbound/{call_id}/context-switch`
- `POST /api/voice/outbound/{call_id}/handback`

The context-switch route records the patient changing dates and intentionally does not call
`schedule_book`. Hand-back calls `schedule_book`, creates a `VoiceConfirm` HITL approval card, and
resumes through the existing `/api/agent/interrupts/{id}/resume` executor. The final Open Dental
cache write stays idempotent through the existing `agent:<idempotency_key>` marker.

The `/voice` UI is now the Priya Recall Workbench, with `ScoreInspector`, `CallQueueDock`,
`LiveTranscript`, `TakeoverBanner`, `HandbackPrompt`, and `VoiceConfirm` states in the dark Ops
aesthetic.

## Verification
Retrieval date: 2026-05-18.

- `uv run pytest`: 104 passed.
- `pnpm test`: 5 workspace suites passed; web 6 tests passed.
- `pnpm e2e`: 28 passed after fixing the read-only chat test's approval probe and increasing the
  marketing crawl timeout for cold route compilation.
- `pnpm build`: green, 41 app routes generated.
- `uv run alembic upgrade head`: green, ran `0005_goal_11`.
- `make eval`: green, 13 suites passed.
- `scripts/audit.sh`, `pnpm antislop`, and `pnpm scan:secrets`: green.
- Live browser proof saved under `docs/test-evidence/v2-goal-11/`. The trace before hand-back is
  `recall_score_batch -> call_start -> call_takeover -> call_transcript_get`, proving the date
  change did not reach booking. After hand-back it adds `schedule_book`, renders `VoiceConfirm`, and
  approval writes one agent-booked appointment.

## Consequences
Outbound voice now uses the same typed HITL mutation path as scheduling. The browser no longer
implies an unsupported voice write; it shows takeover, date-change rollback, hand-back, approval,
and persisted source state.
