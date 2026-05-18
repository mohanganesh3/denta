# 09 - Payroll

## Purpose

Payroll is an honest-preview surface with Gusto demo reads when credentials exist. It must never
imply production payroll posting without Gusto approval.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Payroll                                                    |
| Payroll Preview                                                                   |
| Payroll write-back needs Gusto production approval. I can build a dental-aware     |
| payroll preview and export approved totals to QuickBooks.                          |
|                                                                                  |
| Employee        | Role        | Source       | Hours | Production basis | Status  |
|-----------------+-------------+--------------+-------+------------------+---------|
| [Gusto employee]| Hygienist   | Gusto demo   | 32.0  | OD appointments  | preview |
| [Gusto employee]| Dentist     | Gusto demo   | salary| Collections      | preview |
|                                                                                  |
| [Build preview] [Export journal entry proposal]                                   |
+----------------------------------------------------------------------------------+
```

## Interactions

- Build preview combines Gusto demo employees with Open Dental hours and collections.
- Export creates a QBO journal-entry proposal and pauses for HITL.
- No button posts payroll to Gusto.

## Data Requirements

- Employees, compensation, and schedules come from Gusto demo when configured.
- Hours and production basis cite Open Dental and payment rows.
