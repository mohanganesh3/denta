# CHANGELOG

## 2026-05-17T10:37:34Z — Phase 4 Start

### Completed

- Received exact approval phrase: `APPROVED — BEGIN PHASE 4`.
- Followed session start protocol as far as possible.
- Verified active API health on port 8787.
- Created `AGENT.md`, `PROGRESS.md`, and `CHANGELOG.md` because they did not exist.
- Built the Phase 3 schema layer with Zod backend contracts and TypeScript frontend types.
- Verified schema layer with `npm --workspace @denta/api run typecheck` and `npm --workspace @denta/web run typecheck`.
- Added a checkpointer boundary with explicit SQLite compatibility mode.
- Removed the in-memory checkpointer class from agent graph source.
- Removed the runtime graph iteration cap and replaced it with compile-time cycle validation.
- Reworked the agent stream to emit only five dentist-safe event names.
- Updated the frontend agent stream consumer for the new `status`, `card`, `answer`, `approval_needed`, and `error` events.
- Removed the visible live-workflow strip from agent text rendering.
- Replaced generic Sarvam/fallback prose with deterministic dental workflow answers grounded in current mock data.
- Changed workflow reads from sequential execution to parallel `Promise.all`.

### Decisions Made

- Use the existing TypeScript/Zod repo as the implementation target now.
- Treat Pydantic references from the requested architecture as Zod-equivalent contracts in this TypeScript codebase.
- Do not commit unrelated pre-existing dirty worktree changes; future commits should stage only files changed during this implementation run.
- Production Postgres checkpointing remains a migration risk because the current repo does not include LangGraph.js Postgres checkpoint dependencies; local HITL remains SQLite-backed for this run.

### Failed Approaches / Do Not Repeat

- Starting a second API watcher failed with `EADDRINUSE`; verify the already-running API before launching duplicate watchers.

### Known Issues / Next

- Wire the schema contracts into the graph/checkpoint/API compatibility layer.
- Current approval state is split between frontend local status, approval DB status, and graph checkpoint status.
- Current frontend can still render phase/progress telemetry.
- Compliance still finds raw `JSON.parse` in `catalog.ts` and `sarvam.ts`; these need to move behind typed parsers outside agent code or be replaced by structured SDK handling.
- Card payloads are still legacy card data shapes even though the event envelope is now dentist-safe; typed card conversion remains next.
