# Founder Review - Dentist Reaction and Product Truth

Date: 2026-05-19
Audit target: current working tree at HEAD `6109f67`, with uncommitted source changes present.

## Part A: Dr. Sara Chen, DDS

### Login

The login screen is simple: email, password, submit, forgot password link, and redirect to `/dashboard` after successful auth (`apps/web/app/login/page.tsx`, `apps/web/app/login/LoginClient.tsx`).

Sara reaction: this feels closer to practice software than a marketing page because it does not force a feature tour before login, but the login code still exposes implementation details like `data-auth-provider="authjs-v5"` in the form markup (`apps/web/app/login/LoginClient.tsx`).

### Dashboard

The dashboard immediately shows "Good morning, Sara", a dated practice briefing, money section, production, collections, gap, problem cards, provider production, week strip, AR buckets, open claims, and schedule gaps (`apps/web/app/dashboard/DashboardClient.tsx`).

Sara can see whether the day is good or bad because the UI surfaces production versus target, collection rate, and dollars still needed rather than only a chart (`apps/web/app/dashboard/DashboardClient.tsx`, `apps/api/src/denta_api/routes/kpis.py`).

The page gives actions, not just facts: denied claims, ready claims, recall opportunities, and open slots dispatch commands to the copilot (`apps/web/app/dashboard/DashboardClient.tsx`, `apps/web/app/PracticeCopilot.tsx`).

The numbers come from seeded database tables through KPI and workbench endpoints, with money stored in cents and formatted in the frontend (`apps/api/src/denta_api/routes/kpis.py`, `apps/api/src/denta_api/routes/workbench.py`, `apps/web/app/dashboard/DashboardClient.tsx`).

Sara concern: the right-side agent can be useful, but the actual chat request does not send the current page context to the backend; page context powers suggestions and proactive cards more than agent reasoning (`apps/web/app/PracticeCopilot.tsx`, `apps/web/app/api/agent/proactive/route.ts`).

Sara score for dashboard from source: 8/10 for a demo, [UNVERIFIED] in browser.

### Schedule

The schedule screen renders a day view with operatories, patient names, procedures, CDT codes, production value, computed gaps, a current-time line, and actions to fill or create appointments (`apps/web/app/schedule/page.tsx`, `apps/web/app/clinical-workbench.tsx`, `apps/api/src/denta_api/routes/workbench.py`).

The backend and seed are designed to avoid an empty practice day: seed generation creates dense daily slots, and schedule APIs compute appointments and bookable gap windows from appointment data (`data/seed/dentalgen.py`, `apps/api/src/denta_api/routes/workbench.py`, `apps/api/src/denta_api/routes/kpis.py`).

Sara reaction: this starts to feel operational because open slots show duration and estimated value, but the code only shows a day view; there is no full week grid implementation in the schedule page (`apps/web/app/clinical-workbench.tsx`).

Sara score for schedule from source: 7/10 for a demo, [UNVERIFIED] in browser.

### Claims

The claims screen shows money at risk, status filters, age filtering, selectable rows, display claim numbers, carrier, patient, provider, amount, age, line items, and row actions for appeal/post flows (`apps/web/app/claims/page.tsx`, `apps/web/app/clinical-workbench.tsx`, `apps/api/src/denta_api/routes/workbench.py`).

Sara can act from the screen: buttons dispatch copilot commands, and backend claim APIs create approval proposals rather than posting directly (`apps/web/app/clinical-workbench.tsx`, `apps/api/src/denta_api/routes/claims.py`, `apps/api/src/denta_api/routes/agent.py`).

Sara reaction: this is the strongest pain match because it names dollars at risk and puts appeal/post actions next to real claim rows (`apps/web/app/clinical-workbench.tsx`, `apps/api/src/denta_api/routes/workbench.py`).

Sara score for claims from source: 8/10 for a demo, [UNVERIFIED] in browser.

### Recall

The recall page turns overdue recall into a revenue opportunity and scores patients with treatment value, likelihood, overdue age, and selectable outbound actions (`apps/web/app/recall/RecallClient.tsx`, `apps/api/src/denta_api/routes/workbench.py`).

Sara reaction: this is more useful than a flat due list because it prioritizes who to call first and shows potential value (`apps/web/app/recall/RecallClient.tsx`).

Sara concern: the outbound call path is still a local/REST workflow unless Sarvam and external calling infrastructure are actually configured (`apps/web/app/voice/VoiceClient.tsx`, `packages/agent/src/denta_agent/voice.py`, `apps/api/src/denta_api/routes/voice.py`).

Sara score for recall from source: 7/10 for a demo, [UNVERIFIED] in browser.

### Reports

The reports page shows daysheet, month-close, P&L, AR aging, provider compensation, PDF links, and QuickBooks journal entry approval proposal flow (`apps/web/app/reports/ReportsClient.tsx`, `apps/api/src/denta_api/routes/reports.py`).

Sara reaction: this matches end-of-day and month-end office manager work because it includes collections, adjustments, write-offs, deposits, provider compensation, and approval-gated posting (`apps/web/app/reports/ReportsClient.tsx`, `apps/api/src/denta_api/routes/reports.py`).

Sara concern: the PDFs are generated by a handcrafted backend PDF helper, not a polished report design system (`apps/api/src/denta_api/routes/reports.py`).

Sara score for reports from source: 7/10 for a demo, [UNVERIFIED] in browser.

### Inventory, Payroll, and Inbound Voice

The preview pages honestly label limited functionality and show what data is available versus what is not connected (`apps/web/app/PreviewSurface.tsx`, `apps/api/src/denta_api/routes/preview.py`, `apps/api/src/denta_api/services/gusto_preview.py`).

Sara reaction: honest preview language is better than pretending live inventory counts, inbound voice, or payroll posting are production-ready, but these screens would not close a sale alone (`apps/web/app/PreviewSurface.tsx`).

Sara score for previews from source: 6/10 because honesty helps, but utility is partial.

### Copilot

The copilot loads proactive page-context cards, suggested prompts, sends messages to `/api/agent/stream`, renders tool cards, streams answer chunks, shows citations, and displays approval cards with Approve, Edit, and Deny controls (`apps/web/app/PracticeCopilot.tsx`, `apps/web/app/api/agent/proactive/route.ts`, `apps/api/src/denta_api/routes/agent.py`).

The old "No tool has fired" style debug copy is not present in the component read for this audit (`apps/web/app/PracticeCopilot.tsx`).

If Sara types "show me denied claims", the runtime has a denied-claims intent/profile, SQL builder, database query, citations, and answer formatter (`packages/agent/src/denta_agent/runtime.py`, `apps/api/src/denta_api/routes/agent.py`).

If Sara types "post claim 4473", the backend has display-claim resolution for demo claim numbers, creates a HITL proposal, and resumes approval through `/api/agent/interrupts/{interrupt_id}/resume` (`apps/api/src/denta_api/routes/agent.py`).

Sara concern: the answer stream is paced by `time.sleep(0.08)` after the backend computes the result, so the stream looks live but is not direct live LLM token streaming (`apps/api/src/denta_api/routes/agent.py`).

Sara concern: conversation history is not restored after page refresh; only the thread id is persisted (`apps/web/app/PracticeCopilot.tsx`, `apps/api/src/denta_api/models.py`).

Sara score for copilot from source: 7/10 as a demo agent, [UNVERIFIED] for live browser behavior and Sarvam credentials.

### Overall as Sara

Would I pay for this today: for a pilot demo, yes; for my real practice without confirmed Open Dental, QuickBooks, Gusto, live voice, and durable agent checkpointing, not yet (`apps/api/src/denta_api/services/od_cache.py`, `apps/api/src/denta_api/services/qbo.py`, `apps/api/src/denta_api/services/gusto_preview.py`, `apps/api/src/denta_api/routes/voice.py`, `packages/agent/src/denta_agent/runtime.py`).

Would I tell another dentist: I would show the claims and dashboard workflows first because those screens connect directly to dollars at risk and actions (`apps/web/app/dashboard/DashboardClient.tsx`, `apps/web/app/clinical-workbench.tsx`).

Overall source-based score: 7.5/10 for an interview demo, [UNVERIFIED] until all pages and actions are run in browser.

## Part B: Founder Review

### Product-Market Fit

The specific pain solved in code is practice operations visibility plus approval-gated action proposals: production gaps, denied/ready claims, recall opportunities, schedule holes, daysheet, month-close, and preview workflows (`apps/web/app/dashboard/DashboardClient.tsx`, `apps/web/app/clinical-workbench.tsx`, `apps/web/app/recall/RecallClient.tsx`, `apps/web/app/reports/ReportsClient.tsx`).

The single most compelling feature for Jack is claims money at risk with line items and appeal/post HITL proposals, because the code connects claim rows, denial status, dollars, row actions, approval cards, RBAC, and audit logging (`apps/api/src/denta_api/routes/workbench.py`, `apps/web/app/clinical-workbench.tsx`, `apps/api/src/denta_api/routes/claims.py`, `apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/rbac.py`).

The single most embarrassing gap is that the read agent's serving graph compiles without a checkpointer and the stream endpoint replays generated chunks with sleep, while the product narrative wants a durable live agent (`packages/agent/src/denta_agent/runtime.py`, `packages/agent/src/denta_agent/checkpointing.py`, `apps/api/src/denta_api/routes/agent.py`).

### Agent Truth

"What should I focus on today?" has a runtime intent/profile and SQL-backed today-focus answer path, plus dashboard proactive cards from Next API data (`packages/agent/src/denta_agent/runtime.py`, `apps/web/app/api/agent/proactive/route.ts`).

"Post denied claims" has an approval-gated backend path and frontend approval card rendering, but end-to-end behavior is [UNVERIFIED] without running the browser and API (`apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/routes/claims.py`, `apps/web/app/PracticeCopilot.tsx`).

"Fill schedule gaps" has schedule gap detection, recall scoring, scheduling proposal APIs, and copilot-triggering UI actions, but the final booking path is approval-gated and [UNVERIFIED] in browser (`apps/api/src/denta_api/routes/workbench.py`, `apps/api/src/denta_api/routes/scheduling.py`, `apps/web/app/clinical-workbench.tsx`, `apps/web/app/PracticeCopilot.tsx`).

The agent is proactive in the UI through `/api/agent/proactive`, which fetches dashboard, claims, and recall data and builds page-context suggestions; it is not using the Python `ProactiveAgent` class on this path (`apps/web/app/api/agent/proactive/route.ts`, `packages/agent/src/denta_agent/proactive.py`).

Would an office manager use this daily: the dashboard, claims, recall, schedule, and reports screens are plausible daily workflows; settings, previews, and voice still need production wiring to avoid churn (`apps/web/app/dashboard/DashboardClient.tsx`, `apps/web/app/clinical-workbench.tsx`, `apps/web/app/recall/RecallClient.tsx`, `apps/web/app/reports/ReportsClient.tsx`, `apps/web/app/settings/page.tsx`, `apps/web/app/PreviewSurface.tsx`, `apps/web/app/voice/VoiceClient.tsx`).

### Jack's Hard Questions

"How does this connect to real Dentrix/Open Dental, QuickBooks, and Gusto?" Open Dental cache services and webhook invalidation exist, QuickBooks journal entry posting service exists, and Gusto preview service exists, but the code also includes local fallback/preview behavior when credentials are missing (`apps/api/src/denta_api/services/od_cache.py`, `apps/api/src/denta_api/routes/opendental.py`, `apps/api/src/denta_api/services/qbo.py`, `apps/api/src/denta_api/services/gusto_preview.py`).

"Walk me through a denied claim end to end." The claims workbench returns denied claims and line items; the UI dispatches appeal/post commands; the agent route resolves demo claim numbers, creates pending interrupts, requires RBAC, applies approved actions, and writes audit rows (`apps/api/src/denta_api/routes/workbench.py`, `apps/web/app/clinical-workbench.tsx`, `apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/rbac.py`, `apps/api/src/denta_api/models.py`).

"Can the agent call patients?" The voice page can start an outbound recall workflow and show a transcript; Sarvam STT/TTS proxy endpoints exist; however no real WebRTC/LiveKit calling room was found in the source (`apps/web/app/voice/VoiceClient.tsx`, `packages/agent/src/denta_agent/voice.py`, `apps/api/src/denta_api/routes/voice.py`).

"How do you prevent wrong actions on patient data?" Write actions create HITL proposals, require approval through interrupt resume, check Casbin actions, and write audit logs (`apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/rbac.py`, `apps/api/src/denta_api/models.py`).

### Soul Check

The code shows dental-specific care in the data model, seed, CDT catalog subset, claims, recall, schedule gaps, provider scorecards, daysheet, month-close, and patient workbench details (`apps/api/src/denta_api/models.py`, `data/seed/dentalgen.py`, `data/cdt-2026.csv`, `apps/api/src/denta_api/routes/workbench.py`, `apps/api/src/denta_api/routes/kpis.py`, `apps/api/src/denta_api/routes/reports.py`).

The screen most likely to make a dentist say "finally, someone gets it" is Claims because it starts with money at risk and exposes appeal/post actions with claim-line detail (`apps/web/app/clinical-workbench.tsx`, `apps/api/src/denta_api/routes/workbench.py`).

The screen most likely to feel computer-made is Voice because the outbound transcript path can be local/scripted and there is no real call room in source (`apps/web/app/voice/VoiceClient.tsx`, `packages/agent/src/denta_agent/voice.py`, `apps/api/src/denta_api/routes/voice.py`).

The first change to make it feel real should be to wire the serving agent runtime to durable checkpointing and true live streaming, then make the status bar derive Sarvam/local mode from backend health rather than frontend props (`packages/agent/src/denta_agent/runtime.py`, `packages/agent/src/denta_agent/checkpointing.py`, `apps/api/src/denta_api/routes/agent.py`, `apps/web/app/ProductPageShell.tsx`).

### Moat

The hard-to-build parts already in code are the dental schema, seeded practice operations, semantic SQL validation, claim/schedule/report HITL flows, Casbin authorization, audit rows, and eval suites (`apps/api/src/denta_api/models.py`, `data/seed/dentalgen.py`, `packages/agent/src/denta_agent/validator.py`, `apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/rbac.py`, `scripts/stress_agent.py`, `packages/eval/suites`).

What Jack cannot get from a generic chatbot is a workflow that ties a denied claim row to a CDT line item, a patient, a carrier, an approval card, RBAC permission, and an audit log (`apps/api/src/denta_api/routes/workbench.py`, `apps/web/app/PracticeCopilot.tsx`, `apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/rbac.py`, `apps/api/src/denta_api/models.py`).

The moat is not the marketing copy. The moat is source-grounded dental operations with guarded writes and visible citations; the current repo has the foundation, but production integration proof and durable live agent runtime still need hardening (`packages/agent/src/denta_agent/runtime.py`, `apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/services/od_cache.py`, `apps/api/src/denta_api/services/qbo.py`, `apps/api/src/denta_api/services/gusto_preview.py`).

INTEGRITY: Every claim verified against source code.
[UNVERIFIED] marks require running the app to confirm.
No content copied from planning documents.
