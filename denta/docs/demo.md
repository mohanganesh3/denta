# 3-Minute Demo Film Script

Run the script with:

```sh
make demo
```

`make demo` creates a fresh seed in a temporary database, signs in as the seeded owner, runs five
agent questions, approves one scheduling proposal, pauses and approves one claim-posting action,
checks the reporting HITL gate, then exercises the voice transcript path with the same agent thread
contract. It also renders `dist/demo.mp4` at 3:00 +/- 5s from browser evidence frames. Evidence
lands in `docs/test-evidence/v2-goal-13/demo-run.json`.

## Talk Track

**0:00-0:30** Sara opens `/huddle`. Show production gap, recall candidates, and the `Fill 2:15`
workflow. Approve the HITL card and confirm the appointment write is idempotent.

**0:30-1:30** Priya opens `/voice`. Start outbound recall, trigger takeover, change the requested
date, hand back, and approve the `VoiceConfirm` card. The trace shows no booking tool before
hand-back and one booking after approval.

**1:30-2:15** Marcus opens `/ops` and `/chat`. Ask: "why is L3 collection rate down?" The InfoAgent
answers with SQL grounding, claim citations, and source references. Ask for appeal drafts and show
that claims remain HITL-gated.

**2:15-2:45** Open `/reports`. Generate the month-close packet, show the balanced entries, and
approve the FinancialPost card. If QuickBooks sandbox credentials are absent, the product says so
and creates no posting row.

**2:45-3:00** Open `/inventory`, `/inbound`, and `/payroll`. Each honest preview states what is
wired, what is still gated, and what the agent can safely draft from connected sources.
