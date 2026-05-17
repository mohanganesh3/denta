# TryDenta Non-Scripted Agent QA

Current goal: prove TryDenta behaves like a reusable data-grounded dental operations agent, not one scripted answer per known card or button.

Status legend:
- [ ] not tested
- [~] failing/fixing
- [x] verified with current evidence
- [!] blocked with exact reason

## Non-Scripted Architecture Gates

- [x] verified with current evidence Research doc created at `/Users/mohanganesh/trydenta/docs/AGENT_ARCHITECTURE_RESEARCH.md`.
- [x] verified with current evidence Scripted behavior audit created at `/Users/mohanganesh/trydenta/docs/SCRIPTED_BEHAVIOR_AUDIT.md`.
- [x] verified with current evidence Replacement blueprint created at `/Users/mohanganesh/trydenta/docs/REAL_AGENT_BLUEPRINT.md`.
- [x] verified with current evidence Self-critique created at `/Users/mohanganesh/trydenta/docs/WHY_THIS_IS_NOT_SCRIPTED.md`.
- [x] verified with current evidence Old phrase-router module deleted: `apps/api/src/dentalIntent.ts`.
- [x] verified with current evidence Runner no longer imports old phrase-router helpers.
- [x] verified with current evidence Runner no longer contains `composeWorkflowAnswer`, `WORKFLOW_READS`, `WORKFLOW_WRITES`, or `expandWriteSteps`.
- [x] verified with current evidence New reusable modules exist under `apps/api/src/agent/intent`, `planner`, `dataAccess`, `reasoning`, `viewModels`, and `approvals`.
- [x] verified with current evidence Anti-script tests created at `/Users/mohanganesh/trydenta/tests/agent/non_scripted.spec.ts`.

## Test Evidence

- [x] verified with current evidence API typecheck passed after the non-scripted runner rewrite: `npm --workspace @denta/api run typecheck`.
- [x] verified with current evidence API tests passed after the non-scripted runner rewrite: `npm --workspace @denta/api run test` returned 21 passed and 1 skipped.
- [x] verified with current evidence Root `npm run typecheck` after non-scripted runner rewrite exited 0.
- [x] verified with current evidence Root `npm test` after non-scripted runner rewrite exited 0: 21 passed, 1 skipped.
- [x] verified with current evidence Root `npm run build` after non-scripted runner rewrite exited 0; Vite chunk-size warning only.
- [x] verified with current evidence Root `npm run e2e` after non-scripted runner rewrite exited 0 and wrote `/Users/mohanganesh/trydenta/qa/run-2026-05-17T13-06-04-233Z`.
- [x] verified with current evidence Direct API smoke for unseen questions through `/api/agent/run` covered 13 domains plus unsafe refusal with card/answer events and no forbidden text.
- [x] verified with current evidence Browser visual QA at 1440x900 after non-scripted runner rewrite saved `/Users/mohanganesh/trydenta/qa/non-scripted-run-2026-05-17T13-01-56-931Z/desktop-1440x900.png`.
- [x] verified with current evidence Browser visual QA at 1280x800 after non-scripted runner rewrite saved `/Users/mohanganesh/trydenta/qa/non-scripted-run-2026-05-17T13-01-56-931Z/laptop-1280x800.png`.
- [x] verified with current evidence Browser visual QA at 390x844 after non-scripted runner rewrite saved `/Users/mohanganesh/trydenta/qa/non-scripted-run-2026-05-17T13-01-56-931Z/mobile-390x844.png`.
- [!] blocked with exact reason Browser typed custom-question entry in the in-app Browser: Browser automation reported `virtual clipboard is not installed` for `locator.fill` and `locator.type`; direct API smoke and Playwright e2e covered custom typed questions instead.
- [!] blocked with exact reason Chrome extension/profile availability after non-scripted runner rewrite: Chrome is installed/running and native host manifest is correct, but selected Chrome Profile 11 does not have the Codex Chrome Extension installed/enabled, so `Browser is not available: chrome`.
- [!] blocked with exact reason Computer Use visual confirmation after non-scripted runner rewrite: Computer Use can see Chrome at `localhost:5173`, but the OS screenshot surface rendered a blank page even after reload; Browser and Playwright screenshots are the reliable visual evidence.

## Anti-Script Requirements

- [x] verified with current evidence Same production intent asked five different ways routes to `production` and does not produce identical canned text.
- [x] verified with current evidence Unseen valid questions route through every domain: collections, new patients, moneyball, providers, AR, claims review, claims posted, schedule, phone, payroll, inventory, and reports.
- [x] verified with current evidence Unsafe direct side-effect request routes to refusal and creates no approval steps.
- [x] verified with current evidence Approval planner derives schedule outreach and claim appeal steps from retrieved rows.
- [x] verified with current evidence Approval planner returns no claim approvals when claim rows were not fetched.
- [x] verified with current evidence Claim release remains idempotent and blocked when missing documents are present.
- [x] verified with current evidence Valid but narrow missing-data request answers from available inventory data without asking for irrelevant period/month/provider prompts.

## Browser Evidence Directory

- [x] verified with current evidence Latest Browser screenshot directory: `/Users/mohanganesh/trydenta/qa/non-scripted-run-2026-05-17T13-01-56-931Z/`.
- [x] verified with current evidence Latest Playwright e2e screenshot directory: `/Users/mohanganesh/trydenta/qa/run-2026-05-17T13-06-04-233Z/`.

## Blockers

- [!] blocked with exact reason Chrome extension status for this pass: selected profile lacks the Codex Chrome Extension.
- [!] blocked with exact reason Live Sarvam STT/TTS for this pass: not invoked to avoid real external API usage; voice failure states remain covered by compiled UI code from the prior pass.
