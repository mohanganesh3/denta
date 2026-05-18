# 01 - Dashboard

## Purpose

The dashboard is the dentist's morning operating view. It answers: are we on track today, where is
money leaking, and what can the practice do in the next ninety seconds?

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Dashboard                                   Today May 19   |
| Dashboard                                                                         |
| Production gap and source-backed operations summary                               |
|                                                                                  |
| +----------------------+ +----------------------+ +----------------------------+ |
| | Production           | | Collections          | | Patients                   | |
| | $7,800 / $9,200      | | 96.2%  up 1.4pp      | | 24 today                  | |
| | [########--] 85%     | | Target 98%           | | 3 new  2 no-show          | |
| | Gap -$1,400          | | MTD $142,800         | | Source appointments      | |
| +----------------------+ +----------------------+ +----------------------------+ |
|                                                                                  |
| +--------------------------------------------------------------------------+     |
| | Production trend, 30 days                                                |     |
| | Area chart: daily production vs target. Tooltip shows source and value.  |     |
| +--------------------------------------------------------------------------+     |
|                                                                                  |
| +-------------------------------------+ +----------------------------------+     |
| | Provider scorecards                 | | Schedule gaps today             |     |
| | Dr Patel       $2,450  [####----]   | | 10:30  Op 2  60m  hygiene      |     |
| | Dr Kim         $1,890  [###-----]   | | 14:15  Op 1  45m  restorative  |     |
| | Hyg Torres     $1,200  [##------]   | | [Fill gaps with Copilot]       |     |
| | [View all providers]                | |                                  |     |
| +-------------------------------------+ +----------------------------------+     |
|                                                                                  |
| +-------------------------------------+ +----------------------------------+     |
| | AR aging                            | | Open claims                     |     |
| | 0-30   $42,100  [######]            | | 12 claims over 30d  $18,200    |     |
| | 31-60  $18,200  [###---]            | | 4 claims over 60d   $6,800     |     |
| | 61-90   $9,400  [##----]            | | 2 claims over 90d   $3,100     |     |
| | 90+     $4,200  [#-----]            | | [Review filtered claims]       |     |
| +-------------------------------------+ +----------------------------------+     |
|                                                                                  |
| +--------------------------------------------------------------------------+     |
| | This week: Mon $8,200  Tue $7,800 active  Wed scheduled  Thu scheduled   |     |
| | Week target $46,000   Pace on track                                      |     |
| +--------------------------------------------------------------------------+     |
+----------------------------------------------------------------------------------+
```

## Three-Second Target

The first visible read is `Gap -$1,400` inside the largest KPI card. The second read is the
schedule-gaps card, which offers the immediate action.

## Interactions

- KPI cards open the relevant filtered detail view.
- Production trend hover shows date, production, target, delta, and source query.
- Provider scorecards route to `/providers/[id]`.
- Fill-gaps CTA sends page context to Copilot and starts `/schedule fill-gaps`.
- AR buckets and claim buckets deep-link to filtered `/claims`.

## Data Requirements

- KPI values come from `/api/kpis/*` or the Open Dental cache.
- Production trend is built from procedure log and target rows.
- Schedule gaps are computed from appointments and operatory availability.
- Claims and AR rows cite claim, claimproc, payment, ledger, and source query hashes.
