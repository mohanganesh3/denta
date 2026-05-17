# Why This Is Not Scripted

Last updated: 2026-05-17

## What Was Previously Scripted

The old live agent path had two scripted layers:

- `apps/api/src/dentalIntent.ts` used phrase arrays plus substring matching to pick a workflow.
- `apps/api/src/agent/runner.ts` had a `composeWorkflowAnswer()` branch with one prepared paragraph per workflow.
- The same runner carried static workflow read/write maps and a write expansion function with baked schedule, claim, and inventory identifiers.

That made the product feel like a staged playthrough. A known button or known prompt got a polished answer, while unseen wording could fall through to a generic response or trigger the wrong workflow.

## What Was Deleted

- Deleted `apps/api/src/dentalIntent.ts`.
- Removed `composeWorkflowAnswer()` from the live runner.
- Removed `WORKFLOW_READS`, `WORKFLOW_WRITES`, and `expandWriteSteps()` from the live runner.
- Removed hardcoded schedule outreach IDs from the agent write path.
- Removed claim fallback IDs from the agent write path.
- Removed hardcoded inventory item selection from the agent write path.

## What Is Generic Now

The live runner now follows one reusable pipeline:

1. `apps/api/src/agent/intent/classifier.ts` creates a typed `AgentIntent`.
2. `apps/api/src/agent/planner/readPlanner.ts` maps intent data needs to reusable read tools.
3. `apps/api/src/agent/dataAccess/evidence.ts` converts retrieved rows into an evidence bundle.
4. `apps/api/src/agent/reasoning/reasoner.ts` selects facts, explains them, and writes the recommendation from evidence.
5. `apps/api/src/agent/viewModels/cardFactory.ts` chooses a renderable card from the typed intent and evidence.
6. `apps/api/src/agent/approvals/approvalPlanner.ts` creates approvals only from retrieved rows.

Buttons and typed questions now enter the same backend path. A button can still pass context, but the answer is not a button-specific paragraph.

## How Unseen Questions Route

The classifier scores operating-domain signals, UI context, requested action, risk, entities, and data needs into an `AgentIntent`. The planner does not know the original prompt string. It only sees the typed intent and requests data by need, such as `kpis`, `ar_aging`, `schedule_gaps`, `payroll`, or `inventory`.

The anti-script tests prove this by asking:

- one production intent five different ways,
- unseen questions in every operating domain,
- an unsafe direct side-effect request,
- a valid but narrow missing-data request,
- approval release twice for idempotency.

Those tests live in `tests/agent/non_scripted.spec.ts` and run under the API Vitest suite.

## How Data Grounding Works

The answer text is built from `EvidenceFact` objects. Each fact has:

- `label`,
- `value`,
- `display`,
- `unit`,
- `sourceTool`,
- `sourceSystem`,
- `significance`.

The reasoner uses those facts to produce a summary, recommended action, confidence, and number ledger. The UI card receives the same evidence under `agentEvidence`, so the frontend can show structured cards without parsing prose.

## Approval Grounding

Approvals are now planned from fetched data:

- claim appeal approvals are created only from `get_stalled_claims` rows,
- schedule outreach uses the selected schedule gap plus matching treatment-plan candidates,
- payroll release uses the current payroll period,
- inventory PO uses the highest-cost below-par reorder suggestion,
- report package uses the monthly close record.

If the required rows were not fetched, the planner returns no approval steps instead of inventing fallback IDs.

## What Remains Mocked

The practice data is still mocked in SQLite fixtures. External writes are still simulated by design:

- no real patient messages,
- no real claim submissions,
- no real payroll release,
- no real purchase orders,
- no real CPA email.

That is acceptable for an interview demo because the operational path is real over local data and every risky side effect remains staged behind review.

## Production Deployment Gaps

The current implementation is a TypeScript/Zod compatibility architecture inside the existing repo. To make this production-grade, the next migration should add:

- model-backed structured output for the intent classifier behind the same `AgentIntent` contract,
- durable Postgres-backed graph checkpoints for production HITL,
- fully typed frontend card components generated from the same shared schemas,
- LangSmith or equivalent tracing as the only developer observability channel,
- real connector adapters for PMS, clearinghouse, payroll, inventory, and accounting systems.

The important change is that the demo no longer depends on one canned answer per expected prompt. It now exercises a reusable data-grounded pipeline that can answer questions that were not prewritten.
