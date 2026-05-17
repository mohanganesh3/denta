# DENTAL PLATFORM REBUILD — PROGRESS

Last updated: 2026-05-17T13:08:00Z
Current session working on: Non-scripted agent architecture verification complete; ready for commit/closeout
Last git commit: b031259 phase-7: interview-ready QA loop — verified

## Session Start

- [x] `PROGRESS.md` check: file did not exist; created this baseline.
- [x] `git log --oneline -10` read.
- [x] `CHANGELOG.md` check: file did not exist; created baseline changelog.
- [x] API startup verified through active server at `http://localhost:8787/api/health`; duplicate dev watcher hit `EADDRINUSE` and was stopped.

## PHASE 3 — SCHEMA LAYER

- [x] 3.1 DentalPracticeState schema — `apps/api/src/agent/dentalState.ts`
- [x] 3.2 DentalIntentClassification schema — `apps/api/src/agent/models/intent.ts`
- [x] 3.3 ViewModelUnion schema — `apps/api/src/agent/models/viewModels.ts`
- [x] 3.4 ApprovalItem union — `apps/api/src/agent/models/approvals.ts`
- [x] 3.5 SSE event models — `apps/api/src/agent/models/sseEvents.ts`
- [x] 3.6 Tool input/output models — `apps/api/src/agent/models/toolModels.ts`
- [x] 3.7 Frontend dental types — `apps/web/src/types/dental.ts`
- [x] Typecheck after schema layer — API and web typecheck passed

## PHASE 4 — GRAPH LAYER

- [x] 4.1 Checkpointer boundary — runner now uses `getCheckpointer()`, memory checkpointer removed, SQLite dev mode explicit
- [x] 4.2 Telemetry firewall — `runAgent` and `resumeAgent` now emit only `status`, `card`, `approval_needed`, `answer`, and `error` frames
- [x] 4.3 Typed intent classifier — `apps/api/src/agent/intent/classifier.ts`
- [x] 4.4 Typed intent routing — runner now stores typed `agentIntent` and plans reads from intent data needs
- [x] 4.5 Parallel fetch nodes — workflow read tools now run with `Promise.all`
- [~] 4.6 Typed format nodes — evidence-backed generic card factory added; legacy frontend card payloads still remain
- [x] 4.7 Approval planner — approvals now derive from fetched evidence rows, not fallback IDs
- [~] 4.8 Bounded workflow subgraphs or compatibility executor — live compatibility runner now follows classify → plan reads → evidence → card/answer → approval path
- [~] 4.9 Root graph/export wiring — existing custom graph retained; full LangGraph.js migration remains risk
- [x] 4.10 Iteration cap elimination in graph runtime — runtime cap removed and compile-time cycle validation added

## PHASE 5 — API LAYER

- [ ] 5.1 Typed chat/agent SSE stream
- [~] 5.2 Release endpoint state correctness — active drawer now trusts approval API terminal status; full `/api/agent/resume` status alignment still pending
- [ ] 5.3 Skip endpoint
- [ ] 5.4 Approval queue endpoint
- [ ] 5.5 Dashboard snapshot endpoint
- [ ] 5.6 Voice transcribe endpoint
- [ ] 5.7 Voice synthesize endpoint

## PHASE 6 — FRONTEND LAYER

- [ ] 6.1 Agent stream hook
- [ ] 6.2 Approval queue hook
- [ ] 6.3 Remove permanent chatbot/engine UI
- [ ] 6.4 Dentist-first layout
- [ ] 6.5 Slide-out drawer
- [ ] 6.6 Typed card components
- [ ] 6.7 Ambient action bar
- [ ] 6.8 Approval overlay
- [ ] 6.9 Voice states

## PHASE 7 — TESTING

- [x] Static bad-phrase scan — PASS, no forbidden dentist-facing artifacts in `apps`, `scripts`, or active `qa`.
- [x] `npm run typecheck` — PASS.
- [x] `npm test` — PASS, 21 passed and 1 skipped, including `tests/agent/non_scripted.spec.ts`.
- [x] `npm run build` — PASS after non-scripted rewrite; Vite chunk-size warning only.
- [x] `npm run e2e` — PASS after non-scripted rewrite; latest screenshots in `/Users/mohanganesh/trydenta/qa/run-2026-05-17T13-06-04-233Z`.
- [x] API smoke workflows — PASS for unseen production, collections, new patients, moneyball, providers, AR, claims review, claims posted, schedule, phone, payroll, inventory, reports, and unsafe prompts.
- [x] Approval API smoke — PASS for claim blocked, outreach cleared, payroll cleared, inventory cleared, report cleared, and repeated-click idempotency.
- [x] Browser desktop/laptop/mobile visual QA — PASS via Browser screenshots in `/Users/mohanganesh/trydenta/qa/non-scripted-run-2026-05-17T13-01-56-931Z`.
- [!] Chrome extension smoke or blocked reason — blocked: selected Chrome Profile 11 lacks the Codex Chrome Extension; Chrome is running and native host manifest is correct.
- [!] Computer Use visual confirmation — Computer Use sees Chrome at localhost but the OS screenshot surface rendered blank; Browser and Playwright are the reliable visual evidence.
