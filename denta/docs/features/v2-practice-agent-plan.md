# Denta v2 Practice-Agent Feature Plan

This plan makes the required practice-agent scope explicit. It is subordinate to `MISSION.md`,
`AGENTS.md`, and `docs/PLAN.md`, and it maps each high-ambition feature to the v2 goal that owns it.

## Build Philosophy
Denta v2 should not be a dashboard with chat attached. It should be a practice operating layer:
source-grounded analytics, an agent that can reason over practice data, and HITL-controlled actions
that change the systems a dentist already runs.

Every feature follows the same contract:
- source: Open Dental, QuickBooks Online sandbox, Gusto demo, or pgvector
- citation: every answer and number links back to source rows, API ids, or report run ids
- HITL: every write has signed approval, before/after state, and an audit row
- honesty: preview features say exactly what is and is not wired

## Feature Ownership

| Feature | Goal Owner | Mode | Real Source | Primary Surface | Final Acceptance |
|---|---:|---|---|---|---|
| Chat with practice data | 8 | Full build | Open Dental cache, semantic layer, pgvector | Ops Cockpit `AnswerPanel` | Grounded answers with citations to real ClaimNums and semantic query hashes |
| Automatically posting insurance claims | 8, 12 | Full build for claim workflow, HITL write gate | Open Dental claims and claimprocs | ClaimsAgent and BatchWrite HITL | Agent drafts/posts/appeals only after approval; audit trail complete |
| Automated Scheduling | 9 | Full build | Open Dental appointments, recalls, providers, operatories | Huddle View and Recall Workbench | Fills an open slot after HITL; Open Dental appointment is visible |
| Inventory Management | 12 | Honest preview | QBO vendors and bills; no live counts until scanner/count flow | Inventory preview | Dialog states live inventory is not wired and offers QBO-bill reorder draft |
| Outbound AI Phone Agents for Rescheduling | 11 | Full build | Open Dental recall/schedule plus Sarvam/LiveKit call pipeline | Voice desk and patient simulator | Recorded call books/reschedules with takeover, transcript, and audit |
| Inbound AI Phone Agents | 12 | Honest preview plus simulator | Same Sarvam/LiveKit stack; no production telephony | Inbound preview | Dialog states telephony bridge is not connected and links Twilio path |
| Automating Payroll | 6, 12 | Honest preview with demo reads | Gusto demo, Open Dental hours, QBO journal export | Payroll preview | Shows demo employees or documented fallback; never implies payroll posting |
| Accounting-ready reports | 10 | Full build | Open Dental daysheet + QBO reports/posting | ReportingAgent and PDF review | Month-close PDF opens; QBO journal entries post and reconcile |

## Agent Boundaries

### InfoAgent
Owns chat with data. It can answer KPI, claims, schedule, recall, and report questions only through
semantic tools. It must refuse uncited numeric answers.

### ClaimsAgent
Owns automatic claim workflows: retrieve claims, identify aging/denial patterns, draft appeals, and
post claim notes/updates. All writes require `HITLToken`. The user can ask "draft appeal letters" or
"post these claims," but the agent must pause before mutation.

### SchedulingAgent
Owns schedule gaps, recall scoring, slot selection, and booking. It must cite appointment, recall,
patient, provider, and operatory sources. It uses the Sara storyboard as the canonical first demo.

### VoiceAgent
Owns outbound call orchestration, transcript persistence, takeover, hand-back, and scheduling
delegation. Inbound uses the same pipeline but stays preview-gated until telephony exists.

### ReportingAgent
Owns daysheets, month-close packets, QBO journal entries, deposits, and PDF generation. It must show
T-account previews before posting.

### PreviewAgent
Owns Inventory, Inbound Voice, and Payroll preview language. It must use the canonical honest
pattern: "I don't have X yet - here's what I CAN do."

## Greatest-Version Bar
The build should aim above a portfolio demo:
- a dentist can trust the first screen without reading a manual
- a DSO operator can drill from KPI to source row to action in one flow
- a voice agent can be interrupted like a front-desk teammate
- reports can be opened by an accountant without explaining the product
- every preview earns trust by being explicit about missing wiring

If a shortcut would make a feature look more complete than it is, reject the shortcut and ship the
honest version.
