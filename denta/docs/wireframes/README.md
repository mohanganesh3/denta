# Denta UX Rebuild Wireframes

These wireframes are the build contract for the frontend rebuild. React work must match these
documents before a goal can be marked green.

## Product Principles

- Three-second rule: the urgent number is visually dominant, and the next action is visible without
  scanning the whole page.
- Progressive disclosure: tables, drawers, and detail sheets reveal depth only after intent.
- Role-specific surfaces: dentist, office manager, front desk, and biller defaults differ.
- Copilot is structural: a right-side 360px panel on every product page, collapsible to a 48px rail.
- Density is trust: compact rows, tabular numbers, clear grouping, no decorative pixels.
- Real data only: every number cites Open Dental, QuickBooks sandbox, Gusto demo, or seeded Postgres.

## Screen Inventory

- [App Shell](./00-app-shell.md)
- [Dashboard](./01-dashboard.md)
- [Schedule](./02-schedule.md)
- [Patients](./03-patients.md)
- [Claims](./04-claims.md)
- [Copilot Panel](./05-copilot-panel.md)
- [Recall](./06-recall.md)
- [Reports](./07-reports.md)
- [Inventory](./08-inventory.md)
- [Payroll](./09-payroll.md)
- [Voice](./10-voice.md)
- [Settings](./11-settings.md)
- [Login](./12-login.md)
- [Marketing Home](./13-marketing-home.md)

## Shared Acceptance Notes

- Every product screen reserves the right panel for Copilot unless collapsed by the operator.
- Every page has loading, empty, and error states before implementation is complete.
- Every data table has sort indicators, keyboard focus states, and row-level source references.
- Every chart tooltip names exact value, source system, source table or endpoint, and run time.
- Honest-preview pages say what is wired, what is not wired, and what the agent can do now.
