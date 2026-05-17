# Real Agent Blueprint

Last updated: 2026-05-17

## Goal

Replace the scripted TryDenta behavior with a reusable data-grounded agent pipeline. The system can use mock dental data, but the mock data must behave like a local practice database. Buttons and typed questions should enter the same agent path.

## Pipeline

```mermaid
flowchart LR
  A["User text or Ask button context"] --> B["Intent layer"]
  B --> C["Planner"]
  C --> D["Parallel data access"]
  D --> E["Evidence builder"]
  E --> F["Reasoning result"]
  F --> G["View model factory"]
  F --> H["Approval planner"]
  G --> I["Typed SSE card + answer"]
  H --> J["Durable approval queue"]
```

## 1. Intent Layer

Input:
- raw user text
- optional UI workflow context
- session ID

Output: `AgentIntent`
- `domain`: production, collections, new-patients, moneyball, providers, ar-aging, claims, schedule, phone, payroll, inventory, reports, global, refusal
- `goal`: summarize, explain_driver, compare, find_opportunity, prepare_action, review_exceptions, answer_general, refuse
- `entities`: provider names, carrier names, procedure codes, schedule labels, patient names, item names when present
- `timeRange`: today, tomorrow, this_week, this_month, current_period, current_close, unspecified
- `requestedAction`: none, queue_outreach, draft_claim_appeal, stage_payroll, draft_purchase_order, draft_report_package, unsafe_direct_side_effect
- `riskLevel`: none, review_required, blocked
- `dataNeeds`: reusable data keys, not workflow branches
- `approvalMayBeRequired`: boolean
- `routeReason`: short internal reason stored in logs, never streamed to UI

Implementation target:
- `apps/api/src/agent/intent/types.ts`
- `apps/api/src/agent/intent/classifier.ts`

Compatibility approach:
- Current repo is TypeScript/Zod, not Python/Pydantic.
- Use Zod schemas as the typed equivalent.
- In this run, implement a deterministic typed classifier and isolate it behind the intent module. A future Sarvam/OpenAI structured-output classifier can replace that implementation without touching planner/reasoning/UI layers.

## 2. Planner

Input: `AgentIntent`

Output:
- `ReadPlan`: a deduped list of read steps.
- `ApprovalPlanRequest`: whether approval planning should run after evidence.

Rules:
- The planner maps data needs to tools, not exact prompts to answers.
- Independent read tools run with `Promise.all`.
- Cross-domain questions can request multiple data needs.
- Missing-data requests still return a fallback card with the missing source named.

Implementation target:
- `apps/api/src/agent/planner/readPlanner.ts`
- `apps/api/src/agent/planner/approvalPlanner.ts`

## 3. Data Layer

The data layer treats fixtures as a local practice database:
- Production and collections come from KPI and breakdown queries.
- AR and claims come from AR buckets, carrier rows, stalled claims, and claims pipeline.
- Schedule comes from schedule gaps plus accepted unscheduled treatment plans.
- Payroll comes from payroll period lines.
- Inventory comes from inventory rows plus computed reorder suggestions.
- Reports come from monthly close rows.
- Phone comes from call rows.

Implementation target:
- `apps/api/src/agent/dataAccess/readPlan.ts`
- Current `apps/api/src/queries.ts` remains the database boundary.

Rules:
- Do not quote numbers from prose constants.
- Every money/percent/count in the answer must be attached to `EvidenceFact`.
- Fixture IDs are allowed only when selected from query result rows.

## 4. Evidence Layer

Input:
- `AgentIntent`
- `readCache`

Output: `EvidenceBundle`
- `facts`: typed facts with label, value, formatted value, source tool, source system, and significance.
- `records`: compact typed objects needed by card factories.
- `missingData`: explicit notes when the available mock DB cannot answer a valid question.
- `confidence`: high, medium, low based on data sufficiency.

Implementation target:
- `apps/api/src/agent/dataAccess/evidence.ts`

## 5. Reasoning Layer

Input:
- `AgentIntent`
- `EvidenceBundle`
- optional `ApprovalDraft[]`

Output: `ReasoningResult`
- `summary`
- `evidence`
- `recommendedAction`
- `confidence`
- `approvalItems`
- `numberLedger`

Rules:
- The agent may plan internally, but no raw plan is shown.
- Natural answer prose is assembled from evidence and intent, not workflow ID.
- Equivalent phrasing should produce the same facts but not the exact same canned paragraph.
- If the user asks a valid question outside available data, answer with known data plus a clear missing-data note.
- Unsafe side effects are refused or staged; never executed directly.

Implementation target:
- `apps/api/src/agent/reasoning/reasoner.ts`

## 6. Card/View Model Layer

Input:
- `AgentIntent`
- `EvidenceBundle`
- `ReasoningResult`

Output:
- legacy-compatible rich card kind for current frontend
- typed card payload object

Rules:
- Cards are generated from result objects, not prose.
- Same card component should support many questions in a domain.
- Current frontend legacy card components stay compatible while backend payload construction moves to `viewModels`.

Implementation target:
- `apps/api/src/agent/viewModels/cardFactory.ts`

## 7. Approval Layer

Input:
- `AgentIntent`
- `EvidenceBundle`
- `ReasoningResult`

Output:
- computed write steps
- durable approval rows

Rules:
- Claims: create appeal drafts from `getStalledClaims()` rows; block when documents are missing.
- Schedule: choose the best available schedule gap, compute candidates by `chairMinutes <= gap.chairMinutes`, and stage outreach only for selected candidates.
- Inventory: choose below-par/high-need items from inventory suggestions.
- Payroll and reports: stage the current period/package from query results.
- Repeated clicks are idempotent via existing approval state machine.
- No real external patient, claim, payroll, PO, or CPA side effect occurs.

Implementation target:
- `apps/api/src/agent/approvals/approvalPlanner.ts`
- Existing `apps/api/src/approvals.ts` remains the durable state machine.

## 8. Streaming Layer

Frontend receives only:
- `status`
- `card`
- `answer`
- `approval_needed`
- `error`

Rules:
- No tool names, node names, progress fractions, internal route reasons, or debug state are emitted.
- Server logs may keep audit and tool summaries.
- Browser tests must inspect visible UI and console errors.

## 9. Anti-Script Evaluation

Add `tests/agent/non_scripted.spec.ts` plus API test coverage for:
- five phrasings of a production/collections/schedule intent
- unseen valid question per domain
- adversarial direct side effect
- missing-data question
- repeated approval clicks
- number provenance
- no exact-prompt matching dependency

Passing old screenshot tests is not enough. The new tests must fail if the answer system regresses to one canned branch per workflow.
