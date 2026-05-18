# 07 - Reports

## Purpose

Reports convert operational data into accountant-ready artifacts and QuickBooks posting proposals.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Reports                                                    |
| Reports  [Daysheet] [Month close] [P and L] [AR aging] [Provider scorecards]      |
|                                                                                  |
| +-----------------------------------+ +----------------------------------------+ |
| | Daysheet                          | | Month-close packet                     | |
| | Date: May 19, 2026                | | Month: May 2026                        | |
| | Production, collections, writeoff | | P and L, balance sheet, AR, deposits   | |
| | [Generate PDF]                    | | [Build packet] [Post to QBO with HITL] | |
| +-----------------------------------+ +----------------------------------------+ |
|                                                                                  |
| Recent report runs                                                               |
| Run ID | Type       | Source systems       | Status      | Export | QBO status   |
|--------+------------+----------------------+-------------+--------+--------------|
| 8821   | Daysheet   | OD cache, ledger     | complete    | PDF    | not posted   |
| 8817   | Month close| OD cache, QBO        | needs HITL  | PDF    | waiting      |
+----------------------------------------------------------------------------------+
```

## Interactions

- Generate PDF opens a branded print preview.
- Month-close build produces a packet before any external write.
- QBO posting always opens a financial HITL card with debit and credit preview.
- Errors show the exact external integration response.

## Data Requirements

- Daysheet uses Open Dental procedurelogs, payments, claimprocs, and adjustments.
- P and L and balance sheet use QuickBooks sandbox when connected.
- PDF output is generated server-side and saved with run metadata.
