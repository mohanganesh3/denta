# ADR: V2 Goal 13 Eval, Observability, and Demo Film

## Status
Accepted for local completion; final live QBO proof still depends on sandbox credentials

## Context
Goal 13 is the forcing function for the v2 rebuild. The product needs durable agent-run telemetry,
a broader semantic eval than the original Goal 11 suite, a deploy/final-check gate, and an
unattended demo film that can be inspected without relying on a human browser session.

## Decision
Wire the FastAPI agent-run paths to Logfire through a small `denta_api.observability` boundary.
When `LOGFIRE_TOKEN` is present, events are sent to Logfire; without the token, the same calls stay
local and keep tests deterministic. Every route that creates an `AgentRun` emits a run or
interruption event with tenant, user, thread, run, and action attributes.

Extend `audit_log` with the v2 audit contract fields needed by the schema validator:
`agent_run_id`, `tool_call_id`, `source_system`, `hitl_token_hash`, `status`,
`external_request_id`, and `external_response_id`. Existing rows remain valid because the new
columns are nullable.

Extend `make eval` with `semantic_50`, a 50-case mechanical suite across production, collections,
claims, new patients, AR aging, practice summary, L3 collection drivers, and typo/paraphrase
variants. It writes Goal 13 evidence to `docs/test-evidence/v2-goal-13/semantic-eval-50.json`.

Update `make demo` so `scripts/demo.py` still proves the backend flows through FastAPI TestClient
and additionally renders `dist/demo.mp4` at 3:00 +/- 5s from the browser evidence frames using a
bundled ffmpeg binary from `imageio-ffmpeg`. `scripts/probe_demo.py` verifies the duration in
environments that do not have system `ffprobe`.

## Consequences
The demo film and eval proof are reproducible on a clean local machine without manually opening the
browser. The final `STATUS: COMPLETE` line still cannot be honest until the existing QBO credential
blockers from Goals 5 and 10 are cleared and live sandbox posting is verified.
