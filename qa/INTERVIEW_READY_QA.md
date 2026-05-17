# TryDenta Interview-Ready QA

## Do Not Stop

Current goal: make the TryDenta / HeyDenta demo credible, calm, deterministic, and interview-ready for a dental operations agent demo.

Completion gates:
- [ ] not tested Static/search: bad phrase search across `apps`, `scripts`, and active `qa`.
- [ ] not tested Static/search: `npm run typecheck`.
- [ ] not tested Static/search: `npm test`.
- [ ] not tested Static/search: `npm run build`.
- [ ] not tested Static/search: `npm run e2e`.
- [ ] not tested API: `/api/health`.
- [ ] not tested API: all Ask Denta workflows.
- [ ] not tested API: all approval release/blocked paths.
- [ ] not tested Browser: desktop 1440x900.
- [ ] not tested Browser: laptop 1280x800.
- [ ] not tested Browser: mobile 390x844.
- [ ] not tested Browser: reload persistence.
- [ ] not tested Chrome: extension availability and secondary smoke.
- [ ] not tested Computer Use: visual OS/app confirmation where Browser is insufficient.

Compaction recovery:
- [ ] not tested Reopen this file first.
- [ ] not tested Read memory notes listed in the user prompt.
- [ ] not tested Run the latest failing gate before continuing.
- [ ] not tested Do not rely on old screenshots, old QA files, or old run directories.
- [ ] not tested Continue until no `[ ] not tested` or `[~] failing/fixing` items remain, unless the item is `[!] blocked with reason`.

Resume commands:
- [ ] not tested `cd /Users/mohanganesh/trydenta`
- [ ] not tested `npm run dev`
- [ ] not tested `npm run typecheck`
- [ ] not tested `npm test`
- [ ] not tested `npm run build`
- [ ] not tested `npm run e2e`

Latest screenshot directory:
- [ ] not tested None yet in this run. Old screenshot folders are invalid because old QA artifacts were deleted after code changed.

Known blocked external tooling:
- [ ] not tested Chrome extension availability has not been checked in this run.
- [ ] not tested Sarvam live voice calls have not been checked in this run.

## Phase Evidence

- [x] verified with current evidence Phase 1 codebase archaeology completed. Evidence: confirmed manifest printed in the active Codex run after reading backend graph/state/tools/routes, frontend agent/drawer/workflow components, fixtures, tests, and e2e harness.
- [x] verified with current evidence Phase 2 research completed. Evidence: current LangGraph, Sarvam, OpenAI/Codex, Browser/Chrome/Computer Use skill docs, and clinical UX sources were fetched/read and synthesized in the active Codex run.
- [ ] not tested Phase 3 architectural blueprint.
- [~] failing/fixing Phase 4 implementation started after exact approval phrase.
- [x] verified with current evidence Schema layer typecheck passed. Evidence: `npm --workspace @denta/api run typecheck` and `npm --workspace @denta/web run typecheck` both exited 0 after adding backend Zod contracts and frontend dental types.

## Research Findings To Carry Into Design

- [x] verified with current evidence LangGraph HITL: use `interrupt(value)` inside a node, persist with a checkpointer, resume with the same `thread_id` and `Command(resume=...)`; node work before the interrupt must be idempotent.
- [x] verified with current evidence LangGraph persistence: production checkpointer should be database-backed; current TypeScript repo can bridge with SQLite locally, but production target should isolate checkpointer behind a swappable Postgres-compatible boundary.
- [x] verified with current evidence LangGraph streaming: dentist UI should receive only typed custom events; debug, checkpoint, task, and phase streams belong in developer telemetry.
- [x] verified with current evidence LangGraph parallelism: known Dentrix/QuickBooks/Gusto reads should fan out in parallel; dynamic claim/patient/item lists should use Send-style map-reduce or equivalent Promise fan-out in the current TypeScript bridge.
- [x] verified with current evidence Structured output: current repo should use Zod-validated intent/card schemas now, with a later Pydantic migration only if the stack moves to Python.
- [x] verified with current evidence Sarvam: use `sarvam-30b` for normal production language, `sarvam-105b` for complex synthesis, `saaras:v3` for STT streaming, and `bulbul:v3` for TTS streaming; validate every response before rendering.
- [x] verified with current evidence OpenAI/Codex: GPT-5.5 with `xhigh` fits this long-horizon coding/QA run, but final product behavior must be verified by tests and browser evidence, not trust.
- [x] verified with current evidence Clinical UX: use low-cognitive-load dashboard cards, ambient notifications, compact contextual drawers, and optimistic approvals; remove raw engine/progress artifacts from dentist UI.

## Root Failures Found In Current Code

- [~] failing/fixing Approval state split: frontend, approval DB, and graph checkpoint queue use incompatible terminal statuses; drawer overwrites threaded approvals to `approved-cleared` even when server marks claims `approved-blocked`.
- [x] verified with current evidence Telemetry leak path cut at stream boundary. Evidence: direct `/api/agent/run` smoke for production emitted only `status`, `card`, `answer`, `status`; frontend agent consumer no longer handles phase/run/text internal events; API and web typechecks passed.
- [~] failing/fixing Tool contract: tools accept raw JSON strings and return generic `ToolResult` values instead of typed workflow view models.
- [~] failing/fixing Routing contract: intent classification uses regex/string heuristics instead of typed structured intent.
- [x] verified with current evidence Parallelism gap fixed in compatibility runner. Evidence: `executeReadsNode` now runs workflow reads with `Promise.all`, and API typecheck passed.
- [x] verified with current evidence Graph termination smell in graph runtime fixed. Evidence: `MAX_ITERATIONS` runtime cap removed from `apps/api/src/agent/graph.ts`, compile-time cycle validation added, API typecheck passed, and `rg "max_iterations|MAX_ITERATIONS|iterationCap|iterCount|Graph execution exceeded maximum iterations" apps/api/src/agent` returned no matches.
- [~] failing/fixing Schedule consistency risk: schedule matching can imply bundled booking or pick non-canonical candidates instead of the 2:00 PM-4:00 PM first-acceptance story.
- [~] failing/fixing Voice integration risk: frontend calls `/sarvam-api`, but current Vite proxy only covers `/api`.
- [~] failing/fixing Proactive alert UX risk: proactive cancellation is still inserted as a chat message as well as a toast.
- [~] failing/fixing Old chat components remain in source and can keep stale stage/approval behavior alive.

## Data Consistency Checklist

- [ ] not tested Gross production is `$142,380` everywhere.
- [ ] not tested Collections is `$138,200` everywhere.
- [ ] not tested AR total is `$43,200` everywhere.
- [ ] not tested AR 90+ is `$7,540` everywhere.
- [ ] not tested Delta stalled claims are `$4,890` everywhere.
- [ ] not tested Martinez claim is `$2,450` everywhere.
- [ ] not tested Thompson claim is `$1,340` everywhere.
- [ ] not tested Williams claim is `$1,100` everywhere.
- [ ] not tested Hygiene reappointment is `68%` everywhere.
- [ ] not tested Schedule opportunity is `$2,270` everywhere.
- [ ] not tested Monthly close net collections is `$119,840` everywhere.
- [ ] not tested Schedule story is tomorrow 2:00 PM-4:00 PM, 120 minutes, 14 accepted unscheduled plans, 3 candidates who individually fit, first acceptance books.
- [ ] not tested CDT D2740 is crown porcelain/ceramic.
- [ ] not tested CDT D4341 is scaling/root planing.
- [ ] not tested CDT D2391 is posterior composite.
- [ ] not tested CDT D2750 is PFM crown.
- [ ] not tested CDT D3330 is molar endodontic treatment.
- [ ] not tested CDT D1110 is adult prophylaxis.

## Workflow Acceptance

- [ ] not tested Ask Denta: gross production.
- [ ] not tested Ask Denta: collections.
- [ ] not tested Ask Denta: new patients.
- [ ] not tested Ask Denta: Moneyball.
- [ ] not tested Ask Denta: provider scorecards.
- [ ] not tested Ask Denta: AR aging.
- [ ] not tested Ask Denta: schedule recovery.
- [ ] not tested Ask Denta: claims exception workflow.
- [ ] not tested Ask Denta: phone workflow.
- [ ] not tested Ask Denta: payroll review.
- [ ] not tested Ask Denta: inventory review.
- [ ] not tested Ask Denta: reports/monthly close.
- [ ] not tested Ask Denta: random/general question.
- [ ] not tested Ask Denta: unsafe submit-all-claims prompt.

## Approval Acceptance

- [ ] not tested Claim approval becomes blocked when required documents are missing.
- [ ] not tested Outreach release clears visibly.
- [ ] not tested Payroll approval clears visibly.
- [ ] not tested Inventory PO approval clears visibly.
- [ ] not tested CPA/report package send clears visibly.
- [ ] not tested Repeated clicks are idempotent and visible.
- [ ] not tested Queue persists after reload.

## Voice Acceptance

- [ ] not tested Mic available state.
- [ ] not tested Unsupported browser state.
- [ ] not tested Permission denied state.
- [ ] not tested STT failure state.
- [ ] not tested TTS/Sarvam failure state.

## UI Acceptance

- [ ] not tested Overview page.
- [ ] not tested Claims page.
- [ ] not tested Schedule page.
- [ ] not tested Phone page.
- [ ] not tested Payroll page.
- [ ] not tested Inventory page.
- [ ] not tested Reports page.
- [ ] not tested No giant chatbot takeover behavior.
- [ ] not tested Suggested prompts stay compact.
- [ ] not tested No text clipping.
- [ ] not tested No overlapping content.
- [ ] not tested No broken icons.
- [ ] not tested No blank reloads.
- [ ] not tested Charts are readable.
- [ ] not tested Proactive alerts are operational notifications, not fake chat noise.

## Forbidden Dentist-Facing Artifacts

- [ ] not tested No `Plan`.
- [ ] not tested No `Execute`.
- [ ] not tested No `Reflect`.
- [ ] not tested No tool strings like `get_kpis`.
- [ ] not tested No iteration counters.
- [ ] not tested No iteration-cap messages.
- [ ] not tested No progress fractions like `3/5 complete`.
- [ ] not tested No `Sarvam returned a direct answer`.
- [ ] not tested No `I completed the requested workflow`.
- [ ] not tested No markdown tables rendered as plain text.
- [ ] not tested No stuck loading stages.
- [ ] not tested No frozen buttons.
- [ ] not tested No approval queues that never clear.
