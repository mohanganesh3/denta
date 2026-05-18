# 13 - Marketing Home

## Purpose

Marketing must sell the real product Denta is building, not a generic SaaS promise. The hero uses a
real product screenshot once the dashboard exists.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Denta              Product  Pricing  Blog  About                         Log in   |
+----------------------------------------------------------------------------------+
| Know your practice.                                                              |
| Grow your practice.                                                              |
|                                                                                  |
| Clinical, accounting, and payroll data in one place, with an agent that can       |
| explain the numbers, draft the work, and pause for approval before every write.   |
|                                                                                  |
| [Get started] [See the dashboard]                                                |
|                                                                                  |
| +----------------------------------------------------------------------------+   |
| | Real product screenshot: Dashboard with source-backed values                |   |
| +----------------------------------------------------------------------------+   |
|                                                                                  |
| Connected to: Open Dental, QuickBooks, Gusto                                    |
+----------------------------------------------------------------------------------+
| Agent demo strip                                                                 |
| Query: Show me last month's P and L                                              |
| Stream: supervisor plan, tool calls, citations, chart, grounded answer           |
+----------------------------------------------------------------------------------+
| What Denta automates                                                             |
| +---------------------------+ +---------------------------+                      |
| | Insurance claims          | | Scheduling                |                      |
| | Auto-post, denials, HITL  | | Fill gaps from recall     |                      |
| | [Learn more]              | | [Learn more]              |                      |
| +---------------------------+ +---------------------------+                      |
| | Reports                   | | Voice agent               |                      |
| | Daysheet and QBO posting  | | Outbound calls and recall |                      |
| | [Learn more]              | | [Learn more]              |                      |
| +---------------------------+ +---------------------------+                      |
| | Inventory preview         | | Payroll preview           |                      |
| | QBO vendor spend first    | | Gusto demo reads first    |                      |
| | [Join waitlist]           | | [Join waitlist]           |                      |
| +---------------------------+ +---------------------------+                      |
+----------------------------------------------------------------------------------+
| Pricing: Basic | Pro | Custom                                                    |
| Footer: About | Team | Blog | Careers | Legal | 2026 Denta                       |
+----------------------------------------------------------------------------------+
```

## Interactions

- Get started routes to `/login`.
- See the dashboard routes to authenticated dashboard or login redirect.
- Agent demo strip replays a recorded real agent session after Goal 5.
- Product screenshot is captured from the running dashboard after Goal 3.

## Data Requirements

- No authored KPI numbers in the marketing page.
- Integration marks use official logo assets or plain wordmarks when licensing is uncertain.
