# 02 - Schedule

## Purpose

Front desk and dentists use the schedule page to understand patient flow and fill open chair time.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Schedule                                                   |
| Schedule   [Prev]  Tuesday, May 19, 2026  [Next]   View: [Day] [Week]  [New]      |
| Providers: [All] [Dr Patel] [Dr Kim] [Hyg Torres] [Hyg Adams]                    |
|                                                                                  |
| Time  | Op 1 - Dr Patel        | Op 2 - Hyg Torres      | Op 3 - Restorative     |
|-------+-------------------------+-------------------------+-----------------------|
| 8:00  | Johnson M               | Garcia L                |                       |
| 8:30  | D2740 crown             | D1110 prophy            |                       |
| 9:00  | continuation            | continuation            | Lee K                 |
| 9:30  | available               | Rivera S                | D0120 exam            |
| 10:00 | Chen W                  | D1110 prophy            | continuation          |
| 10:30 | GAP 60m                 | GAP 30m                 | Park J                |
| 11:00 | GAP continuation        | available               | continuation          |
| 11:30 | Patel A                 | Nguyen T                | available             |
| ...   |                         |                         |                       |
|                                                                                  |
| Legend: booked, available, no-show, unconfirmed, current time line                |
+----------------------------------------------------------------------------------+
```

## Interactions

- Click a booked appointment to open a bottom detail sheet with patient, procedure codes, insurance,
  notes, and timeline.
- Click a gap to pin that slot in Copilot and run `slots_find` plus `recall_score_batch`.
- Provider filters narrow columns and preserve the current date.
- Current time line spans all columns and uses the danger token at 1px.

## Data Requirements

- Appointments come from Open Dental cache.
- Procedure codes come from the licensed or documented CDT source in the backend.
- Availability is derived from operatory schedules, appointment patterns, and provider assignment.
