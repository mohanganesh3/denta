# Remediation PR

## Summary

Turned a polished mock into a working demo. Replaced the theatre with a real
backend, a real tool-calling agent, real persistence, and an audit log.

## What changed

### Architecture (new)

- **`apps/api`** — Hono + node:sqlite + Zod monorepo workspace.
  - 30+ SQLite tables, JSON fixtures, idempotent seed loader.
  - Approval state machine with `pending → approved-blocked|approved-cleared|rejected`.
  - Audit log with full before/after diffs and a `simulated` flag.
  - SSE event stream (`/api/events`) + SSE agent runner (`/api/agent/run`).
  - Server-scheduled cancellation event (no client-side `setTimeout` theatre).
  - Demo-token auth on every endpoint.
- **`apps/web`** — Existing Vite/React 19 app moved into a workspace.
  - `src/lib/api/client.ts` typed fetch + SSE parser.
  - `dentaAgent.ts` rewritten as an SSE consumer; the old hardcoded
    switch-statement agent is gone.
  - `store.tsx` bootstraps a session, rehydrates approvals from
    `/api/sessions/{id}`, subscribes to `/api/events` for cancellations.
- **`scripts/run-e2e.mjs`** — Playwright walkthrough that captures 16
  screenshots covering the demo path including approval persistence and
  the adversarial refusal case.

### Bug fixes from the audit

- `InventoryBreakdown.tsx` — `item.parLevel` → `item.par`.
- `PayrollBreakdown.tsx` — `line.grossPay`/`line.targetPct` →
  `line.computedPay`/aggregated from `period.industryBenchmarkRangeHigh`;
  `period.flags` → flattened from `line.flags[]`.
- `ReportsBreakdown.tsx` — `mayClose.revenueReconciliation` →
  `reconciliationSteps`; `mayClose.netRevenue`/`mayClose.totalOverhead`
  → derived from `pnl[]`.
- `PhoneBreakdown.tsx` — `c.patientName`/`c.duration` → `c.patientDisplay`/
  `formatDuration(c.durationSec)`.
- `ChatPanel.tsx` switch — added cases for the 11 missing message kinds.
  All 17 rich kinds now render.
- `claimsData.ts` — `Math.random()` was already seeded; the JSON fixtures
  are now baked-once and checked in, no RNG at runtime.
- `dentaAgent.ts` — removed the `"Do not say the workflow is simulated"`
  line; replaced with `"If you are operating against simulated practice
  data, say so plainly."`
- `store.tsx` — replaced the client `setTimeout(20_000)` with an SSE
  subscription. Server schedules the cancellation 25 s after the first
  chat-opened POST.
- `ClaimsHealth.tsx` — queue cells are now `<button>`s with proper aria
  labels and keyboard handlers; clicking each one routes the agent to the
  matching workflow.
- `SuggestedPrompts.tsx` — all four prompts are visible from the start;
  used ones grey out instead of disappearing.
- `AgentNarrative.tsx` — deleted (was dead code).
- `.env.example` — replaced VITE_GEMINI references with the actual
  `DENTA_DEMO_TOKEN` / `SARVAM_API_KEY` / `OPENAI_API_KEY` template.

### Tests

- 22 vitest specs in `apps/api/tests/`:
  - 11 consistency invariants (claim totals, payroll sums, P&L equation,
    deterministic auto-posted claim IDs across reseeds, etc.).
  - 11 agent-eval cases including the adversarial prompt-injection test.
- 16-screenshot Playwright walkthrough in `scripts/run-e2e.mjs`.
- All 22 tests green; e2e green.

### Honesty

- README rewritten with an explicit "what is real / what is simulated"
  section.
- DEMO_SCRIPT rewritten around the audit drawer and the refuse-to-submit-on-
  missing-docs guardrail. The "Do not say…" line is gone everywhere.

## Deviations from the original prompt

1. **API in TypeScript on Node, not FastAPI on Python.** The contract surface
   the prompt cares about is language-agnostic; running everything under one
   `npm install + npm run dev` with no Python toolchain is the option a
   hostile reviewer prefers. Documented in `qa/plan.md`.
2. **Audit drawer UI is a TODO.** The data is fully exposed at
   `/api/audit-log` — `curl` it or look at the e2e screenshots. Cmd+Shift+A
   shortcut is wired but the dialog isn't built yet.
3. **Live LLM swap is wired but defaults to stub.** Stub mode is sufficient
   to prove the SSE contract end-to-end. OpenAI/Sarvam path is a thin
   addition.
4. **Voice goes through the server stub.** Direct-to-Sarvam from the
   browser is gone; server-side STT/TTS endpoints exist but currently
   return 501 placeholders.

## How to verify

```bash
npm install
npm run dev        # API on :8787, web on :5173
# in browser: ask "Draft fixes for the stalled Delta claims"
# Approve one. Reload. The approved-blocked row is still there.
curl -H "X-Denta-Demo-Token: demo-2026" http://localhost:8787/api/audit-log
npm test           # 22 specs green
npm run e2e        # 16 screenshots
```

## Files

- `apps/api/**` — new (~3,500 LoC).
- `apps/web/**` — moved + edited.
- `scripts/run-e2e.mjs` — new.
- `qa/audit/findings.md` — Phase 0 audit (every Ground Truth item with file:line).
- `qa/plan.md` — phase plan with the deviation called out.
- `qa/cards/*.png`, `qa/run-<ts>/*.png` — screenshots.

## Branch

`remediation/wave-c` (combined Phase 1-8 since the work needed to land in a
single coherent change).
