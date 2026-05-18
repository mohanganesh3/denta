# Goal 1 Storyboard - Marcus Rodriguez

## Surface
`OpsHome`, `KPIWall`, `CommandPalette`, `AnswerPanel`, `BatchDraftHITL`, `DaysheetReview`,
`QBOPostConfirm`, `PayrollPreviewGate`.

## Scene
Marcus Rodriguez, DSO operations manager, opens Denta at 5:30 PM. The Ops Cockpit is a dense
three-pane layout: 220px left nav, center work pane, and a 336px right context panel. The center
pane is the KPI Wall: four location columns by nine metric rows, Inter Tight 13px, Geist Mono
tabular numbers, and compact sparklines per cell.

The Collection Rate row shows L1 at 96.2%, L2 at 95.8%, L3 at 92.0%, and L4 at 96.5%. L3 is down
3.4 percentage points month-to-date. It receives a one-pixel amber border pulse, not a large red
banner.

Marcus presses `Cmd+K` and types "why is L3 collection rate down." The command palette renders a
real query. The right panel becomes a grounded answer document, not a chat bubble. It cites real
Open Dental ClaimNums and the semantic layer metric key. The answer states that eight unpaid claims
older than 60 days total `$14,820`, all tied to Delta Dental of CA, with CARC 96 and RARC N431.

Marcus says: "draft appeal letters for these." The Claims subagent activates. A BatchDraft HITL
card slides into the right panel with eight mini-cards, each showing a preview, confidence, and Edit.
Marcus expands the first, fixes a date, and approves all by typing the count.

At 5:55 PM the Reporting subagent volunteers quietly: "Ready to run daysheet and post deposits to
QuickBooks for all four locations?" Marcus approves. Denta generates the daysheet PDF, posts QBO
sandbox Deposits, and routes payroll to `PayrollPreviewGate` because payroll write-back is preview
gated.

## Required Tool Trace
1. `metrics_compare_window(location_id='L3', metric='collection_rate', window='mtd_vs_prior_mtd')`
2. `claims_aged_by_carrier(location_id='L3', min_age_days=60)`
3. `pgvector_search(query='appeal letter denial reason 213', k=5)`
4. `claim_post_appeal(claim_num=..., hitl_token=...)`
5. `daysheet_generate(date=...)`
6. `qbo_deposit_create(location_id=..., hitl_token=...)`

## HITL Moment
Batch approval displays eight claim previews and requires the typed count before write-back. QBO
financial posting uses the FinancialPost card with T-account preview and sandbox proof.

## Acceptance Fixture
The answer panel must have at least two citations to real ClaimNums, the SQL or semantic-layer query
hash, and an audit id after approval. No answer line can appear without a citation chip.
