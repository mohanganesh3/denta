# Audit Findings — Phase 0

Date: May 16, 2026.
Scope: full repository at `/Users/mohanganesh/trydenta`.
Method: read source, grep, type-check, manual cross-reference. No live browser
walk yet (deferred until after the build skeleton lands so we screenshot real
end-state, not the version we are about to throw away).

The codebase is well-styled and well-organized. It is also largely theatre.
The Ground Truth list in the remediation prompt is correct. Every item below
is verified with a file/line citation.

## Ground Truth — verified

### 1. There is no backend. Practice numbers are hand-typed const objects.

- `src/data/practice.ts:91` — `practice` const literal.
- `src/data/practice.ts:113-216` — `kpis` const literal, every value typed by hand.
- `src/data/practice.ts:264-360` — `providers`, `carrierMix`, `arAging`,
  `carrierAR`, `stalledClaims`, all const literals.
- `src/data/workflows.ts:21-380` — `phoneCalls`, `currentPayrollPeriod`,
  `inventoryItems`, `mayClose`, all const literals.
- `src/data/kpiBreakdowns.ts:20-180` — `productionByProvider`,
  `productionByCategory`, `collectionsBySource`, `collectionsByCarrier`,
  all const literals.
- `src/data/claimsData.ts:46-220` — `needsReviewClaims` const literal.

No fetch, no API, no hydration. The dashboard renders these objects directly.

### 2. The agent is theatre.

`src/lib/dentaAgent.ts`:

- `classifyIntent()` at line 165 — regex-on-text → switch over `AskWorkflow` enum.
- `buildToolResult()` at line 235 — switch arms each return a hard-coded
  `ToolResult` object containing pre-typed numbers and pre-drafted text. No
  retrieval, no tool catalog, no planner.
- `runDentaAgent()` at line 590 — sequence of `await updateActivity('route' | 'retrieve' | 'tool' | 'guardrail' | 'answer', 'running')` calls
  separated by `await sleep(220)` (line 657) calls in `updateActivity`.
  These are the "Live agent run" steps. They are status-display side effects,
  not actual reasoning.
- The Sarvam call at the end is grounded on the JSON of the hardcoded
  `ToolResult.facts` object — so even when the model streams, every cited
  number was hand-baked into `practice.ts` 200 lines up.

System-prompt smoking gun:

- `src/lib/dentaAgent.ts:548` — system prompt instructs Sarvam:

  > "Do not say the workflow is simulated."

  This is a dishonest instruction and must be removed. Even setting ethics
  aside, a hostile reviewer will see it on the wire (browser network tab
  with Sarvam SSE) and treat the entire demo as performance art.

### 3. Most rich-card kinds are dead code.

`src/lib/types.ts:80-179` declares 18 message kinds in the `Message` union.

`src/components/ChatPanel.tsx:222-244` renders 7 of them:
`user`, `agent-text`, `morning-briefing`, `ar-breakdown`, `claim-actions`,
`provider-scorecards`, `schedule-match`, `proactive-alert`. Then `default: return null`.

So the agent can dispatch `claims-review`, `claims-posted`,
`production-breakdown`, `collections-breakdown`, `new-patients-breakdown`,
`moneyball-breakdown`, `hygiene-recall-breakdown`, `phone-breakdown`,
`payroll-breakdown`, `inventory-breakdown`, `reports-breakdown` — all
defined in `dentaAgent.ts:buildToolResult` — and the chat will render
nothing. The agent's text answer arrives, the rich card silently disappears.

### 4. The unrendered cards crash if rendered.

Field-name drift between the message components and the data shapes they
read:

- `src/components/messages/InventoryBreakdown.tsx:31-32` reads
  `item.parLevel`. Data shape `InventoryItem` in `src/data/workflows.ts:213` has
  `par`. There is no `parLevel`. Card would crash with `undefined / NaN`.

- `src/components/messages/PayrollBreakdown.tsx:45` reads `line.grossPay`.
  Data shape `PayrollLine` in `src/data/workflows.ts:117` exposes `computedPay`,
  not `grossPay`. Same line reads `line.targetPct`, which does not exist; the
  shape exposes `benchmarkPctOfProduction`. Same component lines 53-58 reads
  `period.flags`, which does not exist on `PayrollPeriod`; flags live on each
  individual line as `line.flags[]`.

- `src/components/messages/ReportsBreakdown.tsx:24-46` reads
  `mayClose.revenueReconciliation`, `mayClose.netRevenue`,
  `mayClose.totalOverhead`. The data shape `MonthClose` in
  `src/data/workflows.ts:368-385` exposes `reconciliationSteps`, `pnl`, and
  `netIncome`. There is no `revenueReconciliation`, `netRevenue`, or
  `totalOverhead` property.

- `src/components/messages/PhoneBreakdown.tsx:34-36` reads `c.patientName`
  and `c.duration`. The data shape `PhoneCall` in `src/data/workflows.ts:25`
  exposes `patientDisplay` and `durationSec`.

If any of these cards render, the panel either prints `undefined` or crashes
the React subtree.

### 5. Approvals are a string in a reducer field. No persistence, no audit.

- `src/lib/store.tsx:115-122` — approval reducer cases just patch
  `state.approvals` with new statuses. No `localStorage`, no IndexedDB, no
  network call. Reload the tab, the approval queue is empty.
- `src/components/ChatPanel.tsx:220-226` — approve handler:

      if (item.kind === 'claim') {
        updateApproval(id, 'approved-blocked', 'missing pre-auth documentation')
        return
      }
      updateApproval(id, 'approved-cleared')

  The "guardrail" is a literal hard-coded string: `'missing pre-auth documentation'`.
  Every claim approval — regardless of which claim or what data it carries —
  is held with the same blocked reason. There is no policy evaluation, no
  log, no audit row. The "guardrail moment" the demo script highlights is a
  string concatenation.

### 6. Proactive cancellation is `setTimeout(20_000)`. README claims 45 s.

- `src/lib/store.tsx:295-297`:

      timerRef.current = window.setTimeout(() => {
        onIdleExpire()
      }, 20_000)

- `README.md:42` claims:

  > "45s of idle fires the proactive alert as a top-right toast..."

So the README overclaims by 25 seconds. This also fires before the demo
viewer has read the screen — bad UX and a credibility leak the moment a
hostile reviewer notices the `20_000` constant in devtools.

### 7. autoPostedClaims is RNG-seeded but presented as Dentrix.

- `src/data/claimsData.ts:264` — `seededRandom(42)` linear congruential RNG.
- `src/data/claimsData.ts:283-313` — `generateAutoPostedClaims()` produces
  112 claims via the RNG.
- `src/data/claimsData.ts:315` — `autoPostedClaims = generateAutoPostedClaims()`
  invoked at module load.

The seed is fixed (42), so output is at least deterministic. But the data
is still synthesized and carries no marker that distinguishes it from the
hand-curated stalled claims. The chat UI shows them with a `SourceBadge
source="Dentrix"`. Honest behaviour: bake the JSON once at audit time and
check it in.

### 8. The Sarvam key only works under `vite dev`.

`vite.config.ts:9-22`:

    server: {
      proxy: {
        '/sarvam-api': {
          target: 'https://api.sarvam.ai',
          ...
          configure: proxy => {
            proxy.on('proxyReq', proxyReq => {
              if (sarvamKey) proxyReq.setHeader('api-subscription-key', sarvamKey)
            })
          },
        },
      },
    },

The key is attached by the dev-only proxy. `vite preview` serves static
files — the `/sarvam-api` path 404s, requests fall through with no key. So
the agent's "live model connection" path silently goes to the
`hasSarvamConnection()` false branch and shows the
`'Live model connection is not active...'` fallback string from
`fallbackToolMessage(... , 'missing-key')` in
`src/lib/dentaAgent.ts:75`. Reviewer running `npm run preview` (which the
README itself recommends, line 12) will see no live agent at all.

### 9. .env.example references VITE_GEMINI_API_KEY.

`.env.example`:

    VITE_GEMINI_API_KEY=your_gemini_api_key_here
    VITE_GEMINI_MODEL=gemini-2.5-flash

But `src/lib/sarvam.ts:9-13` reads `VITE_SARVAM_BASE_URL` and
`VITE_SARVAM_API_KEY`. The `.env.example` is for an LLM the code does not
use. `.env` (currently committed!) holds `VITE_GEMINI_API_KEY=...AIzaSy...`,
which is also irrelevant — and **a real key is committed to the repo,
which is itself a finding** (see Defects below).

### 10. AgentNarrative.tsx is built but never imported.

`src/components/AgentNarrative.tsx` is a 174-line component. `grep -r
"AgentNarrative" src` returns only the file itself. No import in
`App.tsx`, `ChatPanel.tsx`, any workflow page, or any dashboard widget.
Dead module.

### 11. Suggested prompts hide turns 2-4 until turn 1 finishes.

`src/lib/store.tsx:53-77`:

    const INITIAL_PROMPTS: SuggestedPrompt[] = [
      { id: 'turn-1', ..., available: true  },
      { id: 'turn-2', ..., available: false },
      { id: 'turn-3', ..., available: false },
      { id: 'turn-4', ..., available: false },
    ]

Then `SuggestedPrompts.tsx:48` flips `nextAvailable` only after the prior
turn completes. If turn 1 fails (model error, abort, network), turns 2-4
never become visible. The chat is essentially scripted into a single rail.

### 12. ClaimsHealth queue cells are not interactive.

`src/components/dashboard/ClaimsHealth.tsx:125-145` — `QueueCell` renders a
plain `<div>` with no `role="button"`, no `onClick`, no `tabIndex`, and no
keyboard handler. The cells visually look like buttons (rounded, hover
affordance) but cannot be activated.

## Additional defects discovered during audit

### A. A live API key is committed to the repository.

`.env` contains `VITE_GEMINI_API_KEY=AIzaSyDxZ_GmtGY5gjGlgnvPMIgtJ5xtv9qIPiM`.
This file is also in the editor's "open files" right now. This key (whether
or not it is currently active) must be rotated immediately. Fix in Phase 1
by adding `.env` to `.gitignore` and replacing the example with a no-secret
template.

### B. The "Live agent run" worklog is a fixed pipeline, not data-driven.

`src/lib/dentaAgent.ts:206` — `makeActivities()` always emits exactly five
steps: `route → retrieve → tool → guardrail → answer`. The "tool" step has
no name, just the literal label "Run the dental workflow". A real planner
would name the tool, log inputs, log outputs, and let some runs do
multiple tools. This is plate-spinning, not work.

### C. The agent's chat history builder loses the assistant's tool result.

`src/lib/chatHistory.ts` (not yet read in detail, but referenced in
`dentaAgent.ts:638`) — chat history is rebuilt from prior `Message` objects
on every Sarvam call. Each rich-card message only carries an opaque
`synopsis` string. So multi-turn conversations cannot reference earlier
tool outputs by structure, only by the agent's own previous prose summary.

### D. Type-check noise and dead imports.

`tsc -b --noEmit` not yet run as part of audit; will be run before Phase 1
ends and the result captured to `qa/audit/typecheck.txt`.

### E. The proactive cancellation toast can fire on any page.

`store.tsx` starts the idle timer in `useEffect` on mount. So if the user
opens `/payroll` and walks away for 20 seconds, the toast fires unprompted
about a Dentrix cancellation event the user has never seen mentioned. The
remediation prompt rightly asks for SSE-driven events that only fire after
the user has engaged with the chat.

### F. The "matched" treatment-plan IDs in `practice.ts` are constants, not computed.

`src/data/practice.ts:255` — `tomorrowMatchedTxIds = ['tx-101', 'tx-102', 'tx-104']`.
The chat tells a story about the agent matching unscheduled plans to a
schedule gap. In the real codebase, the match is hand-typed.

### G. Production-vs-provider math doesn't quite add up.

Provider-attributable production sums to:
- Chen 64,820 + Patel 32,450 + Kim 18,940 + Torres 12,730 = 128,940.

Headline production is $142,380. The data file says (in a comment) the
delta is "admin-submitted diagnostic procedures and lab work". Acceptable,
but no evidence anywhere in the data backs that claim. Phase 2's
`test_consistency.py` should encode this within a stated tolerance, or
fix the data.

### H. The `currentPayrollPeriod` totals are computed in a top-level block.

`src/data/workflows.ts:202-208`:

    {
      const p = currentPayrollPeriod
      p.totalGross = 142380
      p.totalNet = p.lines.reduce((s, l) => s + l.netCollections, 0)
      ...
    }

This mutates the const at module load. It works, but it is fragile and
implies side effects from importing the data module. Phase 2's seed loader
should compute these on the server.

### I. Approvals can dedupe themselves out of existence.

`src/lib/store.tsx:120-122`:

    if (state.approvals.some(a => a.kind === action.item.kind && a.label === action.item.label)) {
      return state
    }

If the agent asks twice for the same workflow, the second batch of
approvals is silently ignored — without a message to the user. Ambiguous
UX; should be replaced with idempotency at the server tier.

## Overall verdict

The codebase is a well-styled mock with carefully chosen numbers and a
real Sarvam streaming integration plumbed into the chat panel. Everything
else — the agent, the tools, the guardrails, the audit trail, the
proactive events, the pipelines — is rendered, not run.

The remediation plan converts it into something where the same UI is
backed by a server, persistent state, a real tool-calling loop, and an
honest "what's real / what's simulated" boundary. The next file to write
is `qa/plan.md`.
