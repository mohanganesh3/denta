# ADR: V2 Goal 12 PreviewAgent Honest Screens

## Status
Accepted

## Context
Goal 12 requires Inventory, Inbound Voice, and Payroll surfaces that show the workflow shape without
implying unsupported capability. The mission makes the honesty itself part of trust: the product may
show source state, draftable workflows, and safe operator actions, but it must not claim live
inventory counts, production inbound telephony, or payroll posting without the required external
systems and approvals.

## Decision
Add a Pydantic AI `PreviewAgent` with strongly typed tools:

- `preview_explain`
- `preview_draft_workflow`

Production binds the agent to Sarvam through the OpenAI-compatible endpoint when
`AGENT_LIVE_SARVAM=true` and `SARVAM_API_KEY` is present. Local CI uses a deterministic
`FunctionModel` only to exercise the same typed tool calls and output schema.

Expose `/api/preview/{feature}` for `inventory`, `inbound_voice`, and `payroll`. The route derives
source state from server-side QuickBooks, Gusto, and Sarvam settings, then returns the PreviewAgent
result. No browser bundle receives external API secrets.

The web app ships three surfaces:

- `/inventory` as `InventoryHome`
- `/inbound` as `InboundQueue`
- `/payroll` as `PayrollPreview`

Each screen renders the canonical pattern: "I don't have ... wired up yet - here's what I CAN do".
The static antislop gate now checks the PreviewAgent source for the required honest language and
the banned preview phrases.

## Consequences
The three preview surfaces can be shown in the demo without overstating capability. Future work can
connect QBO vendor bills, Twilio SIP, or Gusto demo reads by changing server-side credentials and
source services without changing the browser contract.
