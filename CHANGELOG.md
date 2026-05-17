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
- Fixed dynamic approval draft arguments for claims, schedule, and inventory so approval rows are no longer created with undefined claim/item data.
- Changed active drawer approval release to trust the approval API terminal status instead of forcing `approved-cleared`.
- Updated proactive/schedule candidate IDs to the canonical Johnson, Cohen, Petrov set worth $2,270.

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
- `/api/agent/resume` still has graph-local `approved/rejected` statuses; active UI bypasses that mismatch through the approval API until graph state is fully aligned.

## 2026-05-17T11:56:00Z — Phase 7 Final Verification

### Completed

- Re-ran affected web typecheck after responsive Overview/TopBar changes.
- Generated fresh laptop and mobile viewport screenshots in `/Users/mohanganesh/trydenta/qa/run-2026-05-17T11-34-viewport-checks-2`.
- Re-ran full command gates: forbidden-artifact `rg`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run e2e`.
- Re-ran direct API workflow smoke for all Ask Denta workflows and unsafe prompt handling.
- Re-ran approval smoke for claim blocked, outreach cleared, payroll cleared, inventory cleared, report cleared, and repeated-click idempotency.
- Verified in-app Browser reload at `http://localhost:5173/`; overview/work queue were visible and forbidden dentist-facing artifacts were absent.
- Fixed D1110 terminology to `Adult prophylaxis` across web data and API fixtures, then reran typecheck, tests, build, and e2e.
- Fixed local Sarvam voice dev proxy by adding `/sarvam-api` Vite proxy with server-side API-key injection.
- Updated `qa/INTERVIEW_READY_QA.md` from scratch-level stale statuses to current evidence-based verified/blocked statuses.

### Decisions Made

- Browser remains the primary localhost evidence path. Browser's live console-log API was not exposed in this session, so console-error coverage comes from the Playwright/e2e and viewport runs.
- Chrome smoke is blocked, not failed product behavior: Chrome is running and the native host manifest is correct, but selected Profile 4 does not have the Codex Chrome Extension installed/enabled.
- Computer Use was kept read-only because the visible Chrome tab is unrelated Claude content and navigating it would interfere with the user's live browser session.

### Known Issues / Next

- Full production-grade LangGraph.js structured-output routing and Postgres checkpoint migration remains an architecture risk; current implementation is a compatibility bridge that enforces the safe user-visible behavior.
- Proactive cancellation data and release path are verified, but the deeper notification-only redesign is still future work.
- Live Sarvam STT/TTS calls were not invoked in this QA pass to avoid real external API usage; code paths and failure states are wired and compiled.

## 2026-05-17T12:51:51Z — Non-Scripted Agent Rebuild

### Completed

- Added current research, scripted-behavior audit, real-agent blueprint, and non-scripted self-critique docs under `docs/`.
- Added typed reusable agent modules for intent classification, read planning, evidence building, reasoning, card creation, and approval planning.
- Rewired `apps/api/src/agent/runner.ts` away from one canned answer per workflow.
- Deleted the orphaned old `apps/api/src/dentalIntent.ts` phrase-router module.
- Added `tests/agent/non_scripted.spec.ts` and wired it into the API Vitest suite.
- Removed stale QA artifacts and regenerated current screenshots.
- Verified root typecheck, root tests, root build, direct API smoke, and e2e pass.
- Verified API tests pass: 21 passed, 1 skipped.

### Decisions Made

- Keep the current custom TypeScript graph compatibility runner for this pass, but make its user-visible behavior follow the reusable agent pipeline.
- Keep legacy frontend card payload names for compatibility while adding `agentEvidence` so cards can progressively move to typed view models.
- Treat deterministic Zod intent classification as the current local substitute for LLM structured output; the same `AgentIntent` contract can be swapped to a model-backed classifier later.

### Known Issues / Next

- Full LangGraph.js Postgres checkpoint migration remains the production-grade architecture gap.
- Frontend still needs deeper typed-card migration; backend now sends evidence-rich legacy-compatible card payloads.
- Chrome and Computer Use are blocked as verification surfaces for this pass; Browser, Playwright, direct API smoke, typecheck, tests, and build completed.

### Verification Notes

- Browser viewport screenshots: `/Users/mohanganesh/trydenta/qa/non-scripted-run-2026-05-17T13-01-56-931Z`.
- Playwright e2e screenshots: `/Users/mohanganesh/trydenta/qa/run-2026-05-17T13-06-04-233Z`.
- Chrome plugin smoke blocked because selected Profile 11 lacks the Codex Chrome Extension even though Chrome and the native host manifest are present.
- Computer Use saw the Chrome tab at `localhost:5173`, but the OS screenshot surface rendered blank; Browser and Playwright remain the visual evidence.
