# 03 - Patients

## Purpose

The patients page is a fast lookup and context surface. It is not a CRM marketing wall; it is a
clinical and operational index.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Patients                                                   |
| Patients  [Search name, phone, carrier] [Status] [Provider] [Recall due]          |
|                                                                                  |
| Patient          | Age | Last visit | Next appt | Provider   | Insurance | Recall |
|------------------+-----+------------+-----------+------------+-----------+--------|
| Johnson, Maria   | 42  | Apr 18     | none      | Dr Patel   | Delta PPO | due    |
| Garcia, Luis     | 36  | May 09     | May 22    | Hyg Torres | BCBS PPO  | set    |
| Lee, Kyra        | 51  | Jan 30     | none      | Dr Kim     | Aetna     | due    |
| Rivera, Sofia    | 29  | May 12     | Jun 03    | Hyg Adams  | MetLife   | set    |
|                                                                                  |
| Detail sheet after row click:                                                    |
| +------------------------------------------------------------------------------+ |
| | Patient summary | visit history | treatment plans | insurance | recalls       | |
| +------------------------------------------------------------------------------+ |
+----------------------------------------------------------------------------------+
```

## Interactions

- Search is debounced and keeps keyboard focus.
- Sort indicators appear on last visit, next appointment, provider, and recall.
- Row click opens a right or bottom sheet depending on viewport.
- Copilot can answer `/patient history [name]` and `/patient insurance [name]`.

## Data Requirements

- Patient rows come from Open Dental patients, appointments, recalls, claims, and insurance cache.
- PHI display follows role permission and tenant scoping.
- Empty state says which filter produced no patients and how to clear it.
