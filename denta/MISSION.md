# FINAL MISSION.md — Codex /goal Prompt for Denta v2 Rebuild

## TL;DR
- Build a clinically credible dental analytics + agent + voice product on real APIs (Open Dental REST, QuickBooks Online sandbox, Gusto Demo) with three full agent builds (Scheduling, Outbound Voice, Reports) and three honest "pipeline preview" features (Inventory, Inbound Voice, Payroll).
- The 13-goal Codex run is gated by storyboard-driven acceptance, a 60-second screenshot look-test, anti-AI-slop linting, and a 3-minute screencast that must play unattended before STATUS: COMPLETE.
- v1 was scaffold-grade because it built to "tests pass" instead of "a real dentist trusts it." v2 inverts that: design and storyboards first, real integrations second, agent third, demo film as final gate.

## Key Findings
1. **Trydenta.com's surface is narrow.** Jack Beecher's thesis (homepage founder letter) is that dental software "gets paid not to" progress — complexity is the incumbents' moat. The site advertises Dentrix + QuickBooks + Gusto integrations but Denta as shipped is an analytics dashboard with five marketed modules (Analytics, AI Integration, Benchmarks, Scorecards, Actionable Insight). AI agents are flagged "Coming soon." The wedge: ship the AI agents Jack hasn't built yet, honestly.
2. **Open Dental's REST API is real and free for developers** with `Authorization: ODFHIR {DeveloperKey}/{CustomerKey}` headers, base `https://api.opendental.com/api/v1`, a published test database, webhook Subscriptions, and 100-item pagination. Per Open Dental's API Permissions page: free "Read All" tier throttles at 1 request / 5 seconds; the $15/month tier (Comm, Documents, InsuranceSimple, Setup, Queries) raises this to 1 request / 1 second. Dentrix is partner-gated; Open Dental is the credible substitute.
3. **QuickBooks Online sandbox** is immediately accessible via developer.intuit.com (up to 5 sandbox companies, free), OAuth 2.0 only, base `https://sandbox-quickbooks.api.intuit.com/v3/company/{realmId}/`, `python-quickbooks` SDK current. Per Intuit Developer Community Blog (Jan 21 2025): "Beginning August 1, 2025, we will be deprecating support for minor versions 1–74. All API requests to the Accounting API will use the minor version 75 by default and previous minor versions will be ignored." Reads are metered (500K/mo free Builder tier), writes free.
4. **Gusto Embedded** has free demo keys at `https://api.gusto-demo.com` for solo developers, but production keys require QA review with [email protected]. Honest preview pattern is correct posture — call demo where possible, label payroll preview clearly.
5. **Sarvam stack is production-ready in Pipecat and LiveKit.** Bulbul v3 — per Sarvam's Bulbul V3 blog (Feb 5 2026): "35+ high-quality voices across 11 Indian languages, all sourced from professional voice artists." Saaras v3 — per Sarvam's ASR blog (Feb 12 2026): "Saaras V3 achieves a word error rate of 19.31 percent" on IndicVoices (10 most popular languages subset), outperforming GPT-4o Transcribe, Gemini 3 Pro, Deepgram Nova-3, and ElevenLabs Scribe v2. `livekit-plugins-sarvam` 1.5.x ships STT + TTS + sarvam-30b/105b LLM with tool calling. WebRTC simulation pattern is supported via LiveKit SmallWebRTCTransport.
6. **Codex CLI v0.130 (May 8, 2026)** supports `/goal` persistence (set features.goals=true in config.toml), memories at `~/.codex/memory/` with phase-2 consolidation, AGENTS.md (32 KiB ceiling), MCP for Playwright, `codex remote-control` for headless app-server control, and `view_image` multi-environment resolution. gpt-5.5 (April 23 2026) at xhigh reasoning is the recommended model with 400K context.
7. **AI-slop fingerprints are catalogable**: purple/blue gradients on white, Inter-everywhere, three-card rounded grids, colored-left-border cards, glassmorphism, centered hero with "Built for the modern team" headline, lucide-react decorative icons without purpose, default shadcn shadows, missing focus rings, h-screen instead of min-h-[100dvh].

## Details

---

### PART A — Strategic Re-Frame

**A1. Why v1 felt soulless (the diagnosis):**
- v1 optimized for `pytest -x` green, not for the moment a dentist looks at the screen and feels "this is mine." Acceptance was code-shaped, not experience-shaped.
- v1 seeded its own data, so the website's claim "connects to Dentrix/QuickBooks/Gusto" was a lie at the artifact level. The agent answered questions about a fiction.
- v1 generated scaffolding before storyboards. Components existed before screens were imagined. shadcn defaults bled through every page because there was no design intent above them.
- v1's agent was technically grounded — it called SQL tools — but the SQL ran against seed data, so grounding was theater.
- v1 had no forcing-function artifact. No 3-minute screencast, no "show this to a dentist" gate. So nothing in the loop punished generic output.

**A2. Felt-experience target (verbatim, embed at top of MISSION.md):**

> When Sara Chen, DDS, opens Denta on her break-room TV at 8:00 AM Tuesday, she should feel the way she feels when she walks into a well-run operatory: the instruments are laid out, the chart is pulled, the assistant has already checked the patient in. The screen should know what today is, what yesterday cost her, and what she can do in the next ninety seconds to close the gap. Nothing should be decorative. Nothing should be in beta unless it says so out loud. And the voice on the speaker, when it calls a patient to fill a 2:15 slot, should sound like a person who has worked at her front desk for two years. If any single screen, any single agent line, any single click makes her pause and think "this is software," we have failed.

**A3. Two-surface strategy.** Denta v2 ships exactly two product surfaces because dentists and DSO operators are different humans with different rooms:
- **Huddle View** — break-room/operatory display, voice-first, big targets, ambient. Sara, solo dentist. Spiritually: Things 3 + Apple Health + Whoop morning view.
- **Ops Cockpit** — desk-bound, multi-pane, command-K, dense. Marcus, DSO ops. Spiritually: Linear + Mercury + Attio.
Both surfaces share tokens but the density coefficient differs (Visual Density 3 vs 8). Marketing site has two teaser screens — one of each — instead of a feature wall.

**A4. The honest-preview pattern as trust signal.** Inventory, Inbound Voice, and Payroll are not faked. Their screens render real shapes (the boxes, the empty states, the agent dialog), but the agent itself answers: *"Inventory wiring is in our pipeline — I can show you the planned workflow, but I'm not reading live counts yet. Want me to draft the supplier reorder workflow against your last 90 days of QBO bills instead?"* This honesty is the trust feature. Faking a number is the soulless failure mode. The antislop linter (Part F) enforces the phrasing.

---

### PART B — Dentist-Day Storyboards

**B1. Sara Chen, DDS — Solo Practice Owner, Tuesday 8:00 AM (Huddle View)**

Sara walks into the break room with coffee. The 32" TV mounted next to the schedule printer is already on — Denta auto-launches on the kiosk Mac mini at 7:30. The screen shows ONE composition: a calm dark-mode card grid, no chrome, no nav. Top-left: today's date in 28pt Fraunces ("Tuesday, May 19"), production goal in a single Geist Mono line ("$9,200 goal · $7,800 scheduled · –$1,400"). Middle: a horizontal recall list — 4 cards, each patient ~$340 average treatment plan value, each with a one-line clinical context ("4 mo since last cleaning · unscheduled #3 MOD") and a quiet teal pill ("Likely to book · 0.78"). Right: a "Today" column showing 11 patients, 2 chair gaps in red but small (the design is to inform, not alarm).

A pill at the bottom right pulses gently: *"Agent is listening."* Sara taps it. The huddle agent speaks (Bulbul v3, voice `aditya` — note `anushka` from Pipecat docs is bulbul:v2 only; v3-compatible speakers are aditya/shubh/ritu/priya per Sarvam's published Bulbul V3 speaker list): *"Good morning. You have two open slots — 10:30 and 2:15. I've pre-scored four recall patients who would likely fill them. Want me to call?"*

Sara: *"Show me the 2:15 candidates."* The recall list filters to two cards with a 200ms cubic-bezier(0.22,1,0.36,1) reorder. Each card now expands inline (no modal — modals are banned on Huddle View): patient first name + last initial, last visit date, treatment plan total, primary insurance, last contact outcome, predicted call duration ("~3 min").

Sara: *"Call Maria first."* The agent confirms: *"Calling Maria G — I'll keep you on the side panel."* A right-edge drawer slides in (transcript stream, agent state badges: STT confidence 0.94, current tool: `schedule_find_slots`, manual takeover button labeled `Take over (⌘T)`). The call plays through the room speaker. Tools fired in order: `schedule_find_slots(date='2026-05-19', duration_min=60, op_pref='hyg-2')` → `patient_get_recall_context(patient_id=2841)` → after Maria accepts → `schedule_book(slot_id=…, hitl=True)`. Sara sees a HITL approval card slide up from the bottom of the drawer: "Book Maria G at 2:15 PM, op 2, hygiene, 60 min. Approve?" She taps Approve. The write-back to Open Dental fires `POST /appointments` with the WebSched-style flow. The drawer collapses. The recall list updates — Maria's card animates out, a "$340 added" tag floats up over today's goal counter, which ticks from $7,800 to $8,140.

Every screen named: `HuddleHome`, `RecallDrawer`, `CallSidePanel`, `HITLApprovalCard`, `TodayColumn`. Every agent line above is the canonical demo script. Every tool call is named, typed, and audit-logged. Acceptance fixture: `goal_1_storyboard_sara.md` references this scene; Playwright trace must reproduce it byte-for-byte during demo film capture.

**B2. Marcus Rodriguez — DSO Operations Manager, 4 Locations, Tuesday 5:30 PM (Ops Cockpit)**

Marcus is at his desk. The cockpit is a 3-pane Linear-grade layout: left nav 220px (Locations, KPIs, Claims, Reports, Agent), center main, right context panel (336px). The center pane is the KPI Wall — Inter Tight 13px tabular nums, 4 location columns × 9 metric rows, sparkline per cell, each cell clickable to drill. Collection Rate row shows: L1 96.2%, L2 95.8%, L3 92.0% (down 3.4pp MTD, the cell pulses with a 1px amber border, not a giant red banner), L4 96.5%.

Marcus hits `⌘K` → types "why is L3 collection rate down." The command palette renders a real query, not a chat prompt. The Info subagent (LangGraph supervisor → InfoAgent) fires `metrics_compare_window(location_id='L3', metric='collection_rate', window='mtd_vs_prior_mtd')` → `claims_aged_by_carrier(location_id='L3', min_age_days=60)` → `pgvector_search('appeal letter denial reason 213', k=5)`. The right panel renders the answer as a structured doc with citations: each claim links to its Open Dental ClaimNum and the SQL that generated the figure ("8 unpaid claims · $14,820 · all carrier Delta Dental of CA · CARC 96 + RARC N431"). The answer is grounded — no narrative without a citation.

Marcus: *"draft appeal letters for these."* The Claims subagent activates. A HITL approval card variant — "BatchDraft" — slides into the right panel: 8 mini-cards stacked, each with a draft preview, an "Edit" inline button, a per-claim confidence score. Marcus expands the first, fixes a date, hits Approve All. The Claims subagent writes each appeal via `claim_post_appeal(claim_num=…, appeal_template=…, hitl_token=…)` against the Open Dental `Claims PUT` endpoint with a custom claim note. Each one returns a 200 OK and the cards collapse to a single line "8 appeals queued · audit a4f2c1".

At 5:55 PM the Reporting subagent volunteers (a quiet notification, not a modal): *"Ready to run daysheet + post deposits to QuickBooks for all 4 locations?"* Marcus approves. The agent generates a 4-location daysheet PDF, posts a `Deposit` to QBO sandbox for each location (mapping clinic Payments to a Deposit against the configured Undeposited Funds account), and queues the payroll preview — which lands on the honest payroll screen because Gusto write-back is preview-gated (Part E3). Screen list: `OpsHome`, `KPIWall`, `CommandPalette`, `AnswerPanel`, `BatchDraftHITL`, `DaysheetReview`, `QBOPostConfirm`, `PayrollPreviewGate`.

**B3. Priya Patel — Treatment Coordinator, Wednesday 2:00 PM Recall Block**

Priya opens the Recall Workbench in Ops Cockpit. 38 patients, default sort: (clinical_priority × unscheduled_tp_value × likelihood_to_book). The top row has a $3,400 unscheduled crown case, last visit 4 mo ago, hygienist note "Patient asked about pricing." A pre-scored "Call Confidence: 0.81" sits in a small chip; hovering shows the model's features (last contact 19 days ago, never no-showed, has email + SMS, primary carrier active).

Priya selects 12 patients (shift-click), clicks "Run Outbound Block." The Voice subagent spawns a queue. Each call opens a WebRTC peer between the operator tab (Priya's transcript-streaming view) and a "simulated patient" tab on the same machine — Codex/MISSION.md documents the bridge pattern so it can be swapped for Twilio SIP later. Sarvam pipeline: `flush_signal=True` on STT, `min_endpointing_delay=0.07`, `turn_detection="stt"`, model `saaras:v3` mode `transcribe`, TTS `bulbul:v3` voice `aditya`. Latency budget: VAD 50ms + STT 300ms + Sarvam-30B 600ms + first-sentence Sarvam-105B 900ms + TTS 200ms ≈ 2050ms perceived.

Call 7 — patient Henry asks: "Will my new BCBS PPO cover the crown if I switch in June?" The Voice subagent's intent classifier crosses the `transfer_threshold` (insurance complexity > 0.7). The transcript banner turns amber: "Recommended takeover." Priya taps `Take over (⌘T)`. The TTS mutes mid-utterance (barge-in handled by Pipecat-style frame interruption). Priya talks live for 90 seconds. She taps `Hand back (⌘H)` and instructs: "Book Henry, June 12 morning." Agent resumes, confirms with patient, fires `schedule_book` with HITL. Audit log captures the takeover window with operator user_id and reason="insurance complexity". Screens named: `RecallWorkbench`, `ScoreInspector`, `CallQueueDock`, `LiveTranscript`, `TakeoverBanner`, `HandbackPrompt`.

---

### PART C — Integration Architecture

**C1. Open Dental (real).** Auth header `Authorization: ODFHIR {DeveloperKey}/{CustomerKey}`; base `https://api.opendental.com/api/v1`; testing credentials `NFF6i0KrXrxDkZHt/VzkmZEaUWOjnQX2z` against the published test database. Endpoints used: `/patients`, `/appointments` (+ `Slots`, `SlotsWebSched`, `/{id}/Confirm`, `/{id}/Break`), `/procedurelogs`, `/procedurecodes`, `/claims`, `/claimprocs`, `/claimprocs/InsAdjust`, `/recalls`, `/payments`, `/insplans`, `/carriers`, `/providers`, `/operatories`, `/appointmenttype`, `/familymodules` (insurance), `/subscriptions` (webhooks). Pagination Limit/Offset, max 100. Throttle 1/5s on free Read-All tier; 1/s on $15/month Comm+Documents+InsuranceSimple+Setup+Queries tier (per Open Dental API Permissions page).

Python client (`packages/opendental_client/`): Pydantic v2 generated models from the schema; one `OpenDentalClient` class with typed async methods; `httpx.AsyncClient` with retry+jitter; structured `OpenDentalError` exceptions; `EventSubscriber` registers a `Subscription` to `/appointments` with `PollingSeconds=5` so the cache invalidates on real practice activity.

**Cache layer (Postgres write-through).** Tables `od_patients`, `od_appointments`, `od_procedurelogs`, `od_claims`, `od_claimprocs` mirror the OD schema with `fetched_at`, `etag_hash`, and `customer_key` tenant column. TTLs: appointments 60s, patients 24h, claims 5m. On webhook → invalidate matching rows. On query → read cache first; on miss/expired → refetch and upsert. The agent never calls Open Dental synchronously in the request path; it queries Postgres and a background refresher keeps the mirror warm. This is how we honor the throttle and still feel instant.

**Fallback.** If the dev API is offline (Open Dental HQ outage or the dev key is rate-limited), a banner appears: "Open Dental connection paused — showing last-synced data from 4 min ago." Seed mode is only used in unit tests, never in the running demo.

**C2. QuickBooks Online sandbox (real).** Developer account at developer.intuit.com → app scope `com.intuit.quickbooks.accounting` → OAuth 2.0 flow against `https://appcenter.intuit.com/connect/oauth2`, tokens from `https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer`. Base `https://sandbox-quickbooks.api.intuit.com/v3/company/{realmId}/`. SDK: `python-quickbooks` 0.9.x with `intuitlib.AuthClient`; minor version pinned ≥75 (per Intuit Developer Community Blog Jan 21 2025: minor versions 1–74 deprecated Aug 1 2025, all requests now default to minor version 75 with prior versions ignored).

**Dental → QBO entity mapping:**
- Per-CDT procedure → `Item` (Service) with income account "Production Income:<provider>"
- Patient → `Customer`
- Day's collected revenue → `SalesReceipt` (cash basis) OR `Invoice` (accrual) per practice setting
- Insurance check → `Payment` linked to outstanding `Invoice`(s) + `Deposit`
- Patient payment → `Payment` + `Deposit`
- Payroll run (from Gusto preview or QBO Payroll JE) → `JournalEntry` debit Wages Expense / Payroll Tax Expense, credit Payroll Liability + Bank
- PPO write-off → line-level discount or `CreditMemo`
- Lab fee → `Bill` against vendor

**Month-close packet:** `report_pnl(method='cash'|'accrual')`, `report_balance_sheet`, `report_aged_receivables`, `report_deposit_reconciliation(start, end)` — each via `/reports/{ReportName}`. Generates a single PDF + raw JSON; the Reporting agent posts the daysheet JEs with HITL approval and emits a per-account proof.

**C3. Gusto.** Demo keys at `https://api.gusto-demo.com` are accessible immediately on developer signup. We integrate the demo for Employees, PaySchedules, Compensations, TimeEntries reads. Production scope requires Gusto Partnerships QA review; until then, Payroll write actions are gated behind the Preview Agent (Part E3) with the honest banner. Dental payroll nuances modeled but not executed: hourly hygienists with production bonuses (computed from OD `procedurelogs.ProvNum`), dentists on % of collections (from `claimprocs.InsPayAmt` + patient payments), salaried front desk, TC commission as % of treatment-plan-acceptance dollars.

**C4. Unified semantic layer.** `packages/semantic/` ships a YAML registry that names every metric with its source binding:

```
collection_rate:
  description: "Collections / Net Production (adjusted)"
  numerator: { source: opendental, sql: "sum(payments.PayAmt) + sum(claimprocs.InsPayAmt where DateCP in window)" }
  denominator: { source: opendental, sql: "sum(procedurelogs.ProcFee where ProcStatus='C') - sum(adjustments.AdjAmt)" }
  cross_source: false
  grain: [date, location, provider]
production_per_chair_hour:
  numerator: { source: opendental }
  denominator: { source: opendental, derived: chair_hours_scheduled }
ar_aging_bucket:
  source: opendental
  optionally_reconciles_to: { source: quickbooks, entity: AgedReceivables }
labor_cost_pct:
  numerator: { source: gusto_or_qbo_je, metric: gross_wages }
  denominator: { source: opendental, metric: collections }
  cross_source: true
  freshness_sla: 24h
```

Every agent answer cites the semantic layer key + source + run timestamp. No metric is computed inline in the LLM.

---

### PART D — Full-Build Feature Specs

**D1. Automated Scheduling.** Inputs: chair-time available (per operatory, per provider, per appointment type from `appointmenttype.Pattern`), production goal gap, recall pool (patients with `recall.DateDue ≤ today + 30d` and no future appointment). Gap-finding algorithm: bin today's day into 5-min slots; mark slots blocked by existing appointments using OD's `Pattern` 'X'/'/' encoding; for each candidate procedure type compute "fitness" = procedure_value × match(provider_skill) × match(chair_constraint) × patient_lift_score. Recall scoring rubric: 0.4·time_since_last_recall_due + 0.2·unscheduled_tp_value/practice_avg + 0.2·prior_show_rate + 0.1·has_active_insurance + 0.1·last_contact_recency. HITL approval card design: patient, slot, provider, procedure, fee, insurance estimate, recall reason. One-click Approve fires `appointments POST` with `pattern`, `AppointmentTypeNum`, `OpNum`, `ProvNum`. Audit row: `actor_id, agent_run_id, tool_call_id, before_state, after_state`. Write-back idempotency via `Idempotency-Key` header (client-side dedupe; OD ignores but our middleware checks).

**D2. Outbound Voice (WebRTC simulation).** Two-tab architecture: operator tab `/voice/desk` mounts `LiveKitClient` and subscribes to room `call-{call_id}` with role `agent_observer`; simulated patient tab `/voice/patient/{call_id}` joins same room with role `patient`. Server uses `livekit-server-sdk` to mint tokens. Conversation graph (LangGraph): nodes `greet → identify → reason_for_call → propose_slot → handle_objection → confirm → close`, edges conditional on `intent_classifier.next`. Sarvam pipeline parameters per LiveKit docs: STT `flush_signal=True`, `min_endpointing_delay=0.07`, `turn_detection="stt"` (Sarvam plugin handles VAD internally — do not pass `vad` to `AgentSession`); TTS `bulbul:v3` `voice="aditya"`, sample_rate 24000; LLM `livekit.plugins.sarvam.LLM(model="sarvam-30b")` for routing, `sarvam-105b-32k` for the first-sentence planner. Manual-takeover button publishes a `takeover` data message; agent pipeline pauses its TTS publisher; operator mic is unmuted on operator tab; on `hand_back`, agent resumes from the last persisted graph state. Transcript persistence: every utterance written to `voice_transcripts(call_id, speaker, text, t_start_ms, stt_conf)` plus `voice_audio_segments` blob in S3 (recording is local to demo, off in prod default). Audit: each tool call from the call has `call_id` and `turn_idx`.

**D3. Accounting-Ready Reports.** Daysheet generator: pulls OD `procedurelogs` + `payments` + `claimprocs` for date X; categorizes by provider, op, payment type; computes production, collections, write-offs, deposits. Renders to a server-side PDF (Playwright print-to-PDF of an internal `/print/daysheet/{date}` page styled with the same design tokens — so the printed artifact is on-brand). Month-close packet: `MonthCloseRun` aggregates 4 daysheets/wk × 4–5 wks, runs QBO `/reports/ProfitAndLoss` + `BalanceSheet` + `AgedReceivables` (cash and accrual side-by-side), generates JE postings, holds them in `pending_journal_entries`, requests HITL approval card "Confirm 23 entries · $182,400 in production, $174,820 collected." On approve, posts via QBO `POST /journalentry` one at a time with idempotency keys and writes the QBO `Id` back to `pending_journal_entries.qbo_id`. Failure handling: any non-2xx pauses the run, surfaces the offending JE in the Ops Cockpit with the QBO error verbatim, lets the operator fix and retry.

---

### PART E — Pipeline Preview Specs (the honest three)

**E1. Inventory.** Screens: `InventoryHome` (empty state designed, not slop — illustration is a single line drawing of a supply drawer, no purple, no gradients), `SupplierList` (showing the supplier rows fetched from QBO `Vendor` as a real signal), `ReorderDraft` (where the agent can produce a draft against historical bill patterns). Agent dialog template: *"I'm not reading live operatory inventory counts yet — that needs a barcode scanner integration or a manual count flow. I can see you spent $4,820 with Patterson Dental in the last 90 days and your average reorder cadence is 31 days. Want me to draft this month's reorder?"* The honest dialog is the feature.

**E2. Inbound Voice.** Screens: `InboundQueue` (empty real-time list with a "No live calls — telephony bridge not connected" banner that links to a `docs/inbound-telephony.md` explaining the Twilio path), `CallSimulator` (lets demo viewer initiate a simulated inbound call against the same Sarvam pipeline as outbound — proves the pipeline works), `ScheduledFollowups` (real data from OD). Agent dialog: *"I can answer simulated calls right now. Production telephony needs a Twilio number and a SIP bridge — that's a 2-day task documented in `docs/inbound-telephony.md`."*

**E3. Payroll.** Screens: `PayrollPreview` (real Gusto demo company `Employees`, `PaySchedules`, `Compensations` reads), `RunBuilder` (dental-aware pre-fill: hygienist hours from OD `appointments.ProvHyg` × `Pattern` length, dentist collections share from `claimprocs.InsPayAmt`+`payments`, TC commission), `ApprovalGate` (the gate that does NOT post). Agent dialog: *"I've built the dental-specific payroll preview using your real Gusto demo data. Posting actual payroll requires Gusto's Partnerships approval — that's a 2-week review I haven't initiated. I can export this to a QBO JournalEntry instead so your books are right."*

**E4. The honest-preview UX language (enforced by linter):**
- "in our pipeline" — allowed; "coming soon" — allowed
- "wired up" / "not wired up yet" — preferred
- "I don't have X yet — here's what I CAN do" — required pattern
- Banned: "We're working on it," "This feature is currently unavailable," any "🚧" / "🔧" emoji, any greyed-out screen with a "Premium" pill.

---

### PART F — Design System V2

**F1. Huddle-view aesthetic.** Density 3/10. Background atmospheric (not flat #000): a layered radial gradient of #0A0E0D → #0F1413 → #07090A. Type Fraunces 28pt for date, Inter Tight 14/16 for body, Geist Mono for numbers. One accent #0F6B5C (a deep teal — chosen because it's far from the #6366F1 indigo-purple "AI default" and reads as clinical-confident, not consumer-cheerful). Targets ≥56px (voice-first, glance-distance UX). Motion 200ms cubic-bezier(0.22,1,0.36,1) on enter, no scale, opacity+y-translate only.

**F2. Ops-cockpit aesthetic.** Density 8/10. Tri-pane 220/center/336. Tabular nums everywhere. ⌘K is the only modal. Hover states explicit on every row. Borders 1px solid var(--line-1) — never shadow-based separators (shadows in dense UIs read as slop). Linear-grade typography rhythm: 13/16 body, 11/14 meta, 24/28 H1.

**F3. Shared tokens** (`packages/tokens/`, exported as CSS vars + Tailwind preset):
- font.display: Fraunces (founder voice and section heads only — used sparingly)
- font.body: Inter Tight (NOT Inter — distinct, intentional)
- font.mono: Geist Mono
- color.accent: #0F6B5C
- color.bg.0: #07090A · bg.1 #0A0E0D · bg.2 #0F1413
- color.line.1: rgba(255,255,255,0.06)
- radius: 8px (banned: 16/24 — too consumer)
- motion.duration: 200ms · motion.ease: cubic-bezier(0.22,1,0.36,1)
- grid: 4px

**F4. The 60-second look-test rubric.** Codex captures a screenshot, opens it with `view_image` after every page change, self-grades against:
1. Is there a single dominant color, not a gradient zoo?
2. Is the page using Inter Tight + Fraunces + Geist Mono and NOT Inter/Roboto/system?
3. Does every interactive element have a visible hover and focus ring?
4. Are numbers in tabular-nums?
5. Is the empty state authored, not a default illustration?
6. Are there fewer than 3 icons per screen, each load-bearing?
7. Is the layout asymmetric (not three-card-grid)?
8. Are headings substantive ("Tuesday, May 19") not generic ("Welcome back, User")?
9. Does the page survive without color (run it through a grayscale filter — does hierarchy hold)?
10. Would a dentist say "this is mine" or "this is software"?

Any "no" fails the goal. The rubric is the gate.

**F5. Anti-AI-slop fingerprint catalog (linter enforced, eslint+stylelint+custom Playwright DOM walker):**
1. Purple/indigo accent (#6366F1, #8B5CF6, #A855F7) → fail
2. `bg-gradient-to-r from-purple-* to-blue-*` class → fail
3. Inter (un-tightened) as primary → fail
4. Three children with identical card heights inside a grid-cols-3 → warn (allowed if explicitly tagged `data-grid="intentional"`)
5. Colored-left-border card (`border-l-4 border-l-{color}`) → fail
6. Default shadcn shadow on cards (`shadow-sm` from default theme) → fail
7. lucide-react icon without a sibling text label or `aria-label` and `data-icon-purpose` → fail
8. `h-screen` instead of `min-h-[100dvh]` → fail
9. Missing `:focus-visible` ring on interactive → fail
10. `bg-white` + `text-slate-*` only (no committed theme) → fail
11. Headline matches /built for the modern (team|workflow|practice)/i → fail
12. `rounded-2xl` or larger on dense Ops surfaces → fail
13. Empty state using stock illustration filename (e.g. `empty.svg`, `no-data.svg`) → fail
14. Hero copy "Get Started Free" without a second specific verb → warn
15. Emoji in production UI (✨ 🚀 ⚡️ 💎) → fail

---

### PART G — Agent Architecture V2

**G1. Topology.** LangGraph 1.2.x supervisor (`create_supervisor()`) over six subagents. Supervisor uses `sarvam-105b-32k` for routing reasoning, subagents use `sarvam-30b` (16k variant) except Reporting and Claims which use `sarvam-105b` for legal-tone drafting. State carries `(tenant_id, user_id, surface, semantic_layer_version)`. Each subagent is a Pydantic AI `Agent[Deps, Output]`.

Subagents:
- **InfoAgent** — read-only Q&A; tools `sql_query(semantic_metric, filters)`, `pgvector_search(query, k)`, `cite_source(ref)`. Output type `GroundedAnswer` (text + list of `Citation{source, ref, run_at}`).
- **SchedulingAgent** — `slots_find`, `recall_score_batch`, `appointment_book`, `appointment_break`, `appointment_confirm`. All writes require `HITLToken`.
- **VoiceAgent** — orchestrates calls; tools `call_start`, `call_takeover_request`, `call_end`, `call_transcript_get`, `schedule_book` (delegates to SchedulingAgent).
- **ReportingAgent** — `daysheet_generate`, `month_close_build`, `qbo_post_je`, `qbo_post_payment`, `qbo_post_deposit`, `report_export_pdf`. All QBO writes HITL.
- **ClaimsAgent** — `claim_get`, `claim_post`, `claim_appeal_draft`, `claim_post_appeal`, `claimproc_adjust`. All writes HITL.
- **PreviewAgent** — `preview_explain(feature)`, `preview_draft_workflow(feature)`. Returns the honest dialog templates from E1–E3.

**G2. Multi-source semantic layer YAML** (see C4) — single source of truth keyed by metric name; the agent loads it on startup; metrics reference it by key. No agent reads tables directly outside the layer.

**G3. Tool catalogue (full list, Pydantic v2 typed args):**
```
# Open Dental
od_patient_get, od_patient_list, od_patient_search
od_appointment_list, od_appointment_get, od_appointment_create,
od_appointment_break, od_appointment_confirm, od_appointment_slots_find
od_appointment_slots_websched
od_procedurelog_list, od_procedurelog_get
od_procedurecode_list
od_claim_list, od_claim_get, od_claim_create, od_claim_update
od_claimproc_list, od_claimproc_update, od_claimproc_insadjust
od_payment_list, od_payment_create
od_recall_list, od_recall_score
od_provider_list, od_operatory_list, od_carrier_list, od_insplan_get
od_subscription_create
# QuickBooks
qbo_customer_upsert, qbo_invoice_create, qbo_payment_create,
qbo_deposit_create, qbo_journalentry_create, qbo_creditmemo_create,
qbo_report_pnl, qbo_report_balance, qbo_report_ar_aging
# Gusto (demo)
gusto_employee_list, gusto_paystub_list, gusto_compensation_list,
gusto_payroll_preview (read-only)
# Semantic / Analytics
sql_query, metric_compute, pgvector_search, cite_source
# Voice
call_start, call_end, call_takeover, call_transcript_get
# HITL
hitl_request, hitl_resolve
# Audit
audit_emit
```
Every tool: Pydantic v2 args model + return model + Casbin policy `g, role, action, resource`. The supervisor refuses any tool call that fails policy and emits an audit row.

**G4. HITL approval card variants per action class:**
- `SingleWrite` — one row of "before → after," Approve / Edit / Deny
- `BatchWrite` — collapsible list with per-item edit; "Approve All" requires the operator to type a count
- `FinancialPost` — shows the JE/Invoice T-account preview; secondary "Show in QBO sandbox after post" toggle
- `VoiceConfirm` — for outbound voice booking confirmations, fires after patient says yes; surfaces transcript snippet that triggered

**G5. Memory + grounding + citation.** AGENTS.md at repo root (immutable contract, ≤32 KiB). Per-tenant memories at `~/.codex/memory/denta-{tenant}.md` for Codex itself; runtime agent memory is Postgres rows (`agent_memories(tenant, key, value, created_at, last_used)`) NOT scraped from logs. Every grounded answer includes at minimum one `Citation` linking to the semantic-layer metric and the source query hash. Pgvector store for unstructured notes (op notes, EOB PDFs OCR'd, Jack Beecher's essays, Levin Group reference docs) embedded via `text-embedding-3-large`.

---

### PART H — Phased Build Plan (13 goals)

Each goal is a `/goal` sub-objective with: deliverables, files touched, acceptance tests, screenshot+screencast diff requirement, definition of done, anti-mock check, 60-second look-test pass.

**Goal 1 — Design before code.** Storyboards B1/B2/B3 written into `docs/storyboards/*.md`; design tokens `packages/tokens/`; look-test rubric in `docs/rubric.md`; antislop linter spec in `tools/antislop/spec.md`. DoD: rubric file referenced by every later goal's acceptance.

**Goal 2 — Storybook wireframes.** Every screen in B1/B2/B3 rendered in Storybook 8 with the v2 tokens and *no* lorem text — values are typed placeholders ("[production goal]") clearly marked. Anti-mock check: zero numeric literals outside `__fixtures__` files.

**Goal 3 — Auth + RBAC + tenant skeleton.** Audit what survives from commit 55124fb. Per-file survival rule: if a file has zero shadcn-default classes AND passes the antislop linter AND has tests, it stays. Otherwise rewrite. Casbin policy file shipped. NextAuth (Auth.js v5) with tenant scoping. Acceptance: cross-tenant access denied test passes.

**Goal 4 — Open Dental client + cache.** `packages/opendental_client/` with all endpoints in Part C1, `apps/api/services/od_cache.py` for write-through Postgres, webhook subscriber. Acceptance: hitting `/api/practices/{id}/appointments?date=today` returns identical JSON whether OD is reachable or the cache is warm; throttle never tripped during a 60s soak test.

**Goal 5 — QuickBooks Sandbox client.** OAuth round-trip, entity mappings in Part C2, idempotent JE poster. Acceptance: create a real `JournalEntry` in a real sandbox company and verify via QBO UI.

**Goal 6 — Gusto demo client OR preview.** Demo client implements reads; PreviewAgent implements write screens. Acceptance: payroll preview shows real demo employees AND the honest dialog renders verbatim from E4.

**Goal 7 — Marketing site + Huddle View + Ops Cockpit.** Two-surface app with REAL data from goals 4–6. Marketing has only two teaser screens. Acceptance: load Huddle View on a freshly-onboarded tenant pointed at OD test database — production, collections, recall list all populate from live API; antislop linter passes on every route.

**Goal 8 — Agent v2 supervisor + InfoAgent.** LangGraph supervisor wired; semantic layer loaded; InfoAgent answers KPI questions with citations. Acceptance: "why is L3 collection rate down?" returns a grounded answer in <3s with at least 2 citations pointing to real OD ClaimNums.

**Goal 9 — SchedulingAgent + automated scheduling.** Full B1 flow operational. Acceptance: from a clean OD test DB state, the agent can fill one of two open slots end-to-end with HITL; OD shows the appointment.

**Goal 10 — ReportingAgent + accounting-ready reports.** Daysheet PDF + month-close packet + QBO posting. Acceptance: a full month-close run produces a PDF that opens, posts ≥10 JEs visible in QBO sandbox, and reconciles to within $0.01.

**Goal 11 — VoiceAgent + WebRTC outbound.** Full B3 flow. Acceptance: a recorded simulated call books an appointment; takeover and hand-back both work; transcripts persisted; audit trail complete.

**Goal 12 — PreviewAgent + 3 honest screens.** E1/E2/E3 ship with the exact dialog language. Acceptance: linter passes for honest-preview phrasing on every screen.

**Goal 13 — Eval harness, observability, deploy, demo film.** Logfire wired to every agent run; pgvector eval suite (50 graded Q/A pairs across the semantic layer); Playwright records the demo film unattended; ffmpeg composites narration over the screencast. Acceptance: `make demo` runs end-to-end with zero manual input, produces `dist/demo.mp4` ≤3 min, every rubric question is `yes` on every captured frame, no antislop lint failure anywhere in the bundle.

---

### PART I — The MISSION.md /goal Prompt (paste into Codex)

````
/goal Build Denta v2 to the felt-experience target paragraph below. Resume from
repo root /Users/mohanganesh/trydenta/denta at commit 55124fb. Replace any file
that fails the "real dentist would trust this" test in Part F4; keep any file
that passes. Run for as many turns as needed; do not stop until STATUS:
COMPLETE conditions are all true.

# FELT EXPERIENCE TARGET
[Embed Part A2 verbatim.]

# STORYBOARDS (CANONICAL — these are acceptance fixtures)
[Embed Part B1, B2, B3 verbatim.]

# HARD RULES
- No mock data anywhere outside __fixtures__/. Every number on every screen
  must trace to Open Dental, QuickBooks Online sandbox, Gusto demo, or
  pgvector — and cite its source. If a metric has no real source, the agent
  must say so out loud using the honest-preview phrasing in Part E4.
- No AI slop. The antislop linter in tools/antislop/ runs in CI and blocks
  merges. Catalog in Part F5.
- No fake capability. Inventory, Inbound Voice, Payroll are honest previews.
  The agent must NEVER imply it has live inventory counts, live inbound calls,
  or write access to payroll.
- The agent ALWAYS cites its sources. A GroundedAnswer without Citation[] is
  a bug.
- HITL is mandatory for every write to Open Dental, QBO, or Gusto. No
  exceptions. HITLToken is non-forgeable (signed, scoped, single-use).

# AGENTS.md CONTENT (write to repo root, then never edit)
[Embed: stack, conventions, file layout, naming, ban list, semantic layer
contract, tool registration rules, HITL token contract, audit row schema.]

# 13 GOALS WITH FULL ACCEPTANCE TESTS
[Embed Part H verbatim, including per-goal screenshot diff requirement and
60-second look-test pass.]

# DEMO FILM SCRIPT (the final acceptance test)
[0:00–0:30] Sara opens Huddle View on a fresh OD test DB. Production gap
$1,400 visible. Agent volunteers fill suggestions. Sara approves one. OD
write-back confirmed visually in a side-by-side OD UI screenshot.

[0:30–1:30] Outbound call to simulated patient (browser tab). Sarvam voice,
real STT/TTS, real LangGraph conversation. Reschedule confirmed. HITL
approval posts to OD. Open Dental UI shows updated appointment.

[1:30–2:15] Marcus opens Ops Cockpit. ⌘K "why is L3 collection rate down?"
InfoAgent answers with SQL grounding and at least 2 citations to real
ClaimNums. Marcus says "draft appeal letters." BatchWrite HITL. Approves.
ClaimsAgent posts to OD. QBO sandbox shows nothing yet (claims are OD-side).

[2:15–3:00] End of day. ReportingAgent generates daysheet PDF. Posts 8+
JournalEntries to QBO sandbox with HITL. Side-by-side QBO UI before/after.
Final shot: agent generates month-close packet PDF; the PDF opens; cash and
accrual P&Ls reconcile within $0.01.

Codex captures this via Playwright video + ffmpeg audio overlay. The output
file is dist/demo.mp4. No manual intervention. No broken steps. No AI-slop
frame.

# 60-SECOND LOOK-TEST RUBRIC
[Embed Part F4 verbatim — 10 yes/no questions; Codex captures screenshot,
runs view_image, self-grades, fails the goal if any answer is "no".]

# ANTISLOP LINTER SPEC
[Embed Part F5 verbatim. tools/antislop/ implements: eslint plugin for class
strings, stylelint plugin for color tokens, Playwright DOM walker for
runtime checks (focus rings, hover states, computed colors). CI gate.]

# RESUME-FROM-55124fb INSTRUCTIONS
- Diff every file in apps/web/ against the antislop linter. If any fail,
  rewrite to the v2 design system.
- Diff every API route against the "real source" rule. If any returns
  seed-only data, rewrite to hit Open Dental cache.
- Keep the auth/RBAC skeleton if it passes; otherwise rewrite per Goal 3.
- The old MISSION.md is dead. This one is the contract.

# COMPACTION PROTOCOL
After every /compact: re-read MISSION.md, AGENTS.md, PLAN.md, STATUS.md, and
the last 30 commits. Re-affirm felt-experience target. Re-check rubric on
the most recently changed surface before continuing.

# STOP CONDITIONS — STATUS: COMPLETE only when ALL are true
(a) All 13 goals report green in STATUS.md
(b) dist/demo.mp4 plays start-to-finish; ffprobe confirms 3:00 ± 5s
(c) Every page passes the 60-second look-test (screenshot rubric green)
(d) Antislop linter, secret scanner (trufflehog), and audit-row schema
    validator all green in CI
(e) `make demo` runs unattended from a fresh clone + .env with real OD,
    QBO sandbox, Gusto demo, Sarvam keys
(f) No occurrence of banned phrases (Part E4) anywhere in built JS bundle
(g) Honest-preview screens render with their canonical agent dialog
````

---

### PART J — Pre-flight Checklist (run before pasting MISSION.md)

1. **Open Dental dev key**: Email vendor.relations@opendental.com with company name, contact, mailing address, the API resources requested (read/create/update for patients, appointments, procedurelogs, claims, claimprocs, payments, recalls, subscriptions), and "Solo developer building dental analytics + agent product, see trydenta.com for the analytics surface, building agentic layer on top." Lead time 1–3 business days. For demo, use the published test credentials immediately: `Authorization: ODFHIR NFF6i0KrXrxDkZHt/VzkmZEaUWOjnQX2z` against `https://api.opendental.com/api/v1`.
2. **QuickBooks Online sandbox**: developer.intuit.com → create account → app "Denta Dev" with scope `com.intuit.quickbooks.accounting` → copy Client ID + Client Secret → set redirect URI `http://localhost:3000/api/auth/intuit/callback` → run OAuth flow once → store refresh_token + realmId in `.env`. Pin `minorversion=75` per Intuit's Aug 2025 deprecation notice.
3. **Gusto demo**: docs.gusto.com signup → create Organization "Denta Dev" → create Application with redirect `http://localhost:3000/api/auth/gusto/callback` → POST `/oauth/token` with `grant_type=system_access` → POST `/v1/partner_managed_companies` to spawn a demo company → store `company_uuid`, access_token, refresh_token. Do NOT request production keys until after MVP demo.
4. **Sarvam keys**: dashboard.sarvam.ai → API Keys → create key → verify against `wss://api.sarvam.ai/speech-to-text-streaming` with `saaras:v3` and `wss://api.sarvam.ai/text-to-speech/stream` with `bulbul:v3 voice=aditya`.
5. **GitHub Actions secrets**: `OPENDENTAL_DEV_KEY`, `OPENDENTAL_CUST_KEY`, `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REFRESH_TOKEN`, `QBO_REALM_ID`, `GUSTO_CLIENT_ID`, `GUSTO_CLIENT_SECRET`, `GUSTO_COMPANY_TOKEN`, `SARVAM_API_KEY`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `OPENAI_API_KEY` (for embeddings only), `DATABASE_URL`, `LOGFIRE_TOKEN`.
6. **Codex config** (`~/.codex/config.toml`):
   ```
   [features]
   goals = true
   memories = true

   [memories]
   disable_on_external_context = false
   min_rate_limit_remaining_percent = 20

   [mcp_servers.playwright]
   command = "npx"
   args = ["-y", "@playwright/mcp@latest"]
   ```
7. **Launch command**:
   ```
   cd /Users/mohanganesh/trydenta/denta
   git checkout -b v2-rebuild
   codex
   /goal $(cat MISSION.md)
   ```

## Recommendations
1. **Paste MISSION.md as one /goal at session start; do not split.** Codex /goal persistence and AGENTS.md re-loading on /compact only work if the contract is monolithic.
2. **Run goals 1–2 (design + Storybook) before any code changes.** v1's mistake was code-first. Storyboards as fixtures are the new acceptance shape.
3. **Treat the demo film as primary, the test suite as secondary.** Tests prevent regressions; the film proves trustworthiness. If the film looks soulless, ship nothing.
4. **Hold the line on honest previews.** When the build pressure says "just fake an inventory count for the demo," refuse — the honesty is the trust signal Jack's homepage essay implicitly demands ("the more complexity they added, the more you would rely on their company for support" — Denta's wedge is to be the honest opposite).
5. **Stage rollout**: complete goals 1–7 (real integrations + surfaces) before touching agents. Then 8–12 in order. Goal 13 only after every prior STATUS is green.
6. **Thresholds that change the plan**: if Open Dental dev-key approval takes >5 business days, proceed with the public test credentials for all of goals 4–7 and revisit production keys at goal 13. If Gusto demo onboarding fails, downgrade payroll to a 100% preview surface (no read access) — same UX, less wiring.

## Caveats
- **Trydenta's two essays ("Moneyball for Dental" and "State of Dental Software 2026") could not be retrieved verbatim** — the site is client-side-rendered and the article bodies are not crawlable by the available fetcher. The homepage founder letter is the verbatim long-form Jack Beecher text I could capture, and it articulates the same "incentive problem" thesis as the second essay's dek ("The industry has an incentive problem. Here's what needs to change."). If Kumar can pull the rendered text from a logged-in browser session, drop both essays into `data/jack-essays/*.md` so the InfoAgent can ground answers in them via pgvector.
- **Dartmouth CS** specifically is not stated on trydenta.com/team — the page only says "student at Dartmouth." Treat "CS undergrad" as user-provided context, not site-verified.
- **Gusto Embedded production access** is gated by partner QA review with [email protected]; a solo developer cannot ship payroll write-backs without that approval. Honest preview is therefore not just a UX choice but a regulatory one.
- **Codex /goal is experimental.** It runs until its stop conditions are met or quota is exhausted. Run on a scratch branch. Use `/goal pause` if drift is observed.
- **Latency numbers (≈2s perceived first-audio)** are derived from Sarvam published benchmarks plus reasonable VAD/network assumptions; measured latency on a real network may be ±400ms. The Voice subagent must log per-turn latency and surface anomalies.
- **Antislop linter coverage is heuristic** — it catches the 15 catalog items but not all bad design. The 60-second look-test rubric is the human-in-the-loop check that catches what the linter can't.
- **Bulbul v3 speaker selection**: `aditya`, `shubh`, `ritu`, `priya` are v3-compatible (per Sarvam's published 35+/39-speaker list); `anushka` is bulbul:v2-only — do not pass it to a v3 settings block.

## Completion Table
| Part | Covered? |
|---|---|
| A. Strategic Re-Frame (diagnosis, felt-experience, two-surface, honest preview) | ✅ |
| B. Three Storyboards (Sara/Marcus/Priya, ~600 words each, screens+tools+HITL) | ✅ |
| C. Integration Architecture (OD, QBO, Gusto, unified semantic layer) | ✅ |
| D. Full-Build Specs (Scheduling, Outbound Voice, Reports) | ✅ |
| E. Pipeline Preview Specs + canonical UX language | ✅ |
| F. Design System v2 + 60-second look-test rubric + anti-slop catalog | ✅ |
| G. Agent Architecture v2 (supervisor + 6 subagents + tool catalogue + HITL + memory) | ✅ |
| H. 13-goal Phased Build Plan with acceptance tests | ✅ |
| I. The MISSION.md /goal prompt (paste-once) | ✅ |
| J. Pre-flight checklist (OD/QBO/Gusto/Sarvam/Codex config + launch command) | ✅ |