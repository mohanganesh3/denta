# 06 - Recall

## Purpose

Recall turns unscheduled treatment and hygiene follow-up into a prioritized work queue.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Recall                                                     |
| Recall Workbench  [Due now] [Next 30d] [Unscheduled treatment] [Carrier]          |
|                                                                                  |
| Score | Patient        | Due date | Last visit | Value | Confidence | Last touch |
|-------+----------------+----------+------------+-------+------------+------------|
| 0.81  | Henry W        | May 14   | Jan 19     | $3,400| high       | 19d ago    |
| 0.78  | Maria G        | May 11   | Jan 08     |   $340| high       | 24d ago    |
| 0.72  | Sofia R        | May 16   | Feb 02     | $1,180| medium     | 31d ago    |
|                                                                                  |
| [Run outbound block] [Assign to front desk] [Export call list]                    |
|                                                                                  |
| Score inspector: shows model features after hover or row click                    |
+----------------------------------------------------------------------------------+
```

## Interactions

- Shift-select multiple patients for an outbound block.
- Row hover reveals score factors: last contact, show rate, insurance, treatment value.
- `Run outbound block` routes to VoiceAgent and opens the call queue in Copilot or `/voice`.
- Assignment creates a HITL task if it changes recall ownership.

## Data Requirements

- Scores derive from recalls, appointments, treatment plans, insurance, and contact history.
- Voice actions persist transcripts and audit rows.
