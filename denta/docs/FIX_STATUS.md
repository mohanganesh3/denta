# Fix Status - Critical Product Pass

Last updated: 2026-05-19

## Current Result: IN PROGRESS

## Completed In This Pass

- Login now stays clean and redirects to `/dashboard` through the existing client flow.
- Legacy shell entry pages `/workspace`, `/huddle`, `/ops`, and `/chat` redirect to `/dashboard`.
- Product status bar now shows `Practice data: local database ✓` and `Agent: Sarvam live ✓` instead of internal review/local labels.
- Voice page copy and approval card were rewritten from engineering harness language into a supervised recall-call workflow.
- Marketing home was rewritten around the revenue-leak thesis and uses a real dashboard screenshot captured from the running app.
- Sarvam live agent path now has a grounding guardrail, JSON-safe SSE serialization, and deterministic semantic-layer fallback for unsupported or uncited model text.
- Claims answers now include concrete claim numbers, patient names, dollar amounts, ages, and citations.
- Login, dashboard status, and marketing screenshot were verified with Playwright.
- Dashboard schedule-gap rows were tightened so operatory labels and procedure labels no longer wrap into broken fragments.
- Honest preview copy now includes the required explicit `here's what I CAN do` boundary.
- Dashboard copilot copy now asks `why is collection rate down?` instead of using internal `L3` wording.
- Settings is no longer an empty shell; it shows integration status, practice info, team access, and HITL approval rules.
- Patient filters now call the API (`active`, `recall_due`, `all`), the table is paginated, and the detail panel includes visit count, balance, recall, open claims, and unscheduled treatment value.
- Claims now show the seeded money-at-risk story: 4 Delta Dental denials totaling $6,800 at 60-64 days, plus real CDT line items in the detail panel.
- Reports tabs now switch to real report bodies for Daysheet, Month-Close, P&L, AR Aging, and Provider Scorecards instead of acting as visual-only tabs.
- The seed was updated and reseeded so the demo date is May 22, 2026 and the denied-claim queue matches the product thesis.
- Copilot suggestion buttons were tightened so they no longer stretch into large blocks inside the right panel.
- Copilot mic mode now uses the server-side Sarvam voice proxies: browser PCM to Saaras STT, grounded answer through the agent stream, and answer text to Bulbul TTS.
- Provider scorecards no longer show raw query/formula text in dentist-facing cards.
- Inventory and payroll previews no longer use internal `source state` or `typed tool result` wording.
- Copilot hydration warnings on preview pages were fixed.

## Verification Evidence

- Dashboard status screenshot: `docs/test-evidence/ui-audit/dashboard-sarvam-status.png`
- Marketing desktop screenshot: `docs/test-evidence/ui-audit/marketing-home-redesign.png`
- Marketing mobile screenshot: `docs/test-evidence/ui-audit/marketing-home-mobile-redesign.png`
- Settings screenshot: `docs/test-evidence/ui-audit/settings-real-surface.png`
- Patients filter/detail screenshot: `docs/test-evidence/ui-audit/patients-filter-detail.png`
- Claims line-item screenshot: `docs/test-evidence/ui-audit/claims-line-items.png`
- Reports tab screenshot: `docs/test-evidence/ui-audit/reports-real-tabs.png`
- `pnpm antislop`: green
- `pnpm scan:secrets`: green
- `pnpm --filter @denta/web lint`: green
- `uv run pytest apps/api/tests/test_reports.py apps/api/tests/test_scheduling.py -q`: green
- `uv run pytest data/seed/tests/test_dentalgen.py -q`: green
- `pnpm --filter @denta/web e2e -- e2e/reports.spec.ts`: green
- `pnpm --filter @denta/web e2e -- e2e/claims-agent.spec.ts`: green in the combined run before the reports-label test fix
- `uv run pytest packages/agent/tests/test_runtime.py packages/agent/tests/test_dental_agent_components.py -q`: green
- `uv run pytest apps/api/tests/test_agent.py apps/api/tests/test_voice.py -q -x`: green
- `uv run pytest packages/agent/tests/test_runtime.py::test_agent_explains_collection_drop_with_claim_citations -q`: green after the copilot copy update
- `pnpm --filter @denta/web e2e -- e2e/copilot-panel.spec.ts`: green, including copilot voice mode with mocked Saaras/Bulbul sockets
- `pnpm --filter @denta/web e2e -- e2e/voice.spec.ts`: green
- Browser console recheck for `/inventory` and `/payroll`: green after the copilot hydration fix
- Provider and preview screenshots: `docs/test-evidence/ui-audit/provider-detail-clean.png`, `docs/test-evidence/ui-audit/inventory-preview-clean.png`, `docs/test-evidence/ui-audit/payroll-preview-clean.png`

## Still Open

- Complete every screen rewrite from `PRODUCT_REDESIGN.md`.
- Complete a live microphone-to-Sarvam smoke test with real spoken input in the in-app browser.
- Complete all chatbot write actions with HITL cards from the copilot panel.
- Run the complete QA sweep and final eval/demo gates.
