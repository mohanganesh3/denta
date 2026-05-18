# 04 - Claims

## Purpose

The claims page is the biller's work queue and the trust anchor for auto-posting insurance claims.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Claims                                                     |
| Claims  [All] [Draft] [Submitted] [Paid] [Denied] [Appealed]   [Search]           |
| Filters [Carrier] [Provider] [Age] [Date range]                                   |
|                                                                                  |
| Sel | Claim # | Patient        | Provider   | Carrier       | Amount | Status | Age |
|-----+---------+----------------+------------+---------------+--------+--------+-----|
| [ ] | 4471    | Johnson, M     | Dr Patel   | Delta Dental  | $1,240 | Paid   | 18d |
| [ ] | 4472    | Garcia, L      | Hyg Torres | BCBS PPO      |   $380 | Sub    | 12d |
| [ ] | 4473    | Lee, K         | Dr Kim     | Delta Dental  | $2,100 | Denied | 64d |
| [ ] | 4474    | Rivera, S      | Hyg Adams  | MetLife       |   $280 | Draft  |  2d |
|                                                                                  |
| Batch actions: [Post selected claims] [Draft appeals] [Export]                   |
|                                                                                  |
| Claim detail sheet: line items, CDT codes, insurance, EOB, timeline, audit        |
+----------------------------------------------------------------------------------+
```

## Interactions

- Data table has fixed header, compact 32px rows, checkbox selection, and visible sort state.
- Status pills use small semantic dots plus text. No emoji indicators.
- `Post selected claims` routes to ClaimsAgent and produces a HITL card in Copilot.
- `Draft appeals` creates editable appeal drafts and never posts without HITL.
- Clicking a citation chip from Copilot highlights the matching claim row.

## Data Requirements

- Claim data comes from Open Dental claims and claimprocs cache.
- Amounts cite claim line items or claimproc rows.
- Posting writes are HITL-gated and idempotent; audit rows are required.
