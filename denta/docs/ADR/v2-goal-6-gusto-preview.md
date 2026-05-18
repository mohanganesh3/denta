# ADR: V2 Goal 6 Gusto Demo Client and Payroll Preview Gate

## Status
Accepted for implementation; live demo reads activate when Gusto credentials are present

## Context
Goal 6 requires either a Gusto demo client or an honest payroll preview. The product must not imply
that it can run payroll unless Gusto access and approval are in place. The local `.env` does not yet
contain `GUSTO_COMPANY_UUID` or `GUSTO_ACCESS_TOKEN`, so the UI needs to render the payroll workflow
shape while saying exactly what is wired and what is still gated.

## References
Retrieval date: 2026-05-18.

- Gusto Embedded getting started:
  `https://docs.gusto.com/embedded-payroll/docs/getting-started`. The docs identify the demo base
  URL as `https://api.gusto-demo.com` and show the partner-managed company flow.
- Gusto Embedded pay schedules API:
  `https://docs.gusto.com/embedded-payroll/v2024-03-01/docs/manage-pay-schedules-api`. The docs
  describe pay schedules as the API model for when employees work and when they are paid.
- Gusto Embedded compensation API:
  `https://docs.gusto.com/embedded-payroll/reference/post-v1-compensations-compensation_id`. The
  docs describe employee compensation fields and payment-unit behavior.
- Gusto Embedded developer page:
  `https://embedded.gusto.com/developers`. Gusto states that production keys require an end-to-end
  payroll app review with the Embedded Technical Solutions team because payroll has regulatory and
  control requirements.

## Decision
Create `packages/gusto_client` as a typed async Python client for the Gusto demo API. It supports
employees, pay schedules, payrolls, and compensations, sends `Authorization: Bearer ...` and
`X-Gusto-API-Version` server-side only, and returns Pydantic v2 models.

Expose `/api/payroll/preview` through FastAPI. When Gusto credentials are present, the route reads
real demo employees and pay schedules and returns the canonical payroll gate copy. When credentials
are absent, the route returns a clearly marked preview response with no employee rows and the exact
dialog:

`I don't have Gusto demo credentials yet - here's what I CAN do: build the dental payroll preview
shape from Open Dental hours, keep payroll posting gated, and export approved totals to a QBO
JournalEntry once accounting is connected.`

Add `/payroll` in the web app as a quiet Ops Cockpit page. It renders the credential state, employee
rows when available, dental payroll inputs, and a locked posting gate. No payroll write action exists
in the UI or API.

## Consequences
Goal 6 can move forward without claiming payroll write capability. A real Gusto demo credential drop
immediately switches the same route from preview mode to live demo reads. Later ReportingAgent work
can export approved payroll totals to QuickBooks while Gusto payroll posting remains behind the
production approval boundary.
