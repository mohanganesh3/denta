# 08 - Inventory

## Purpose

Inventory is an honest-preview surface. It shows the intended workflow and real vendor spend when
available, while saying clearly that live operatory counts are not wired yet.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Inventory                                                  |
| Inventory Preview                                                                 |
| I don't have live inventory counts yet - that wiring is in our pipeline.           |
| I can show QBO vendor spend patterns and draft a reorder workflow.                 |
|                                                                                  |
| +-----------------------------------+ +----------------------------------------+ |
| | Supplier spend                    | | Draft reorder workflow                 | |
| | Patterson Dental   $4,820 90d     | | Pull last 90 days of QBO bills         | |
| | Henry Schein       $2,940 90d     | | Group by category and cadence          | |
| | Local lab          $1,420 90d     | | Operator confirms par levels           | |
| +-----------------------------------+ +----------------------------------------+ |
|                                                                                  |
| Supplier rows from QBO Vendor and Bill APIs when connected                         |
+----------------------------------------------------------------------------------+
```

## Interactions

- Vendor rows open supporting bill history.
- Copilot responds with the canonical honest-preview phrasing.
- Draft reorder workflow creates a non-posting document only.

## Data Requirements

- Vendor spend comes from QuickBooks sandbox.
- Without QBO credentials, show connection state and no authored spend numbers.
