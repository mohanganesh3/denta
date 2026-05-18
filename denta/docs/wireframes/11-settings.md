# 11 - Settings

## Purpose

Settings is the source-of-truth surface for integrations, users, roles, locations, and agent
preferences.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Settings                                                   |
| Settings  [Integrations] [Users] [Roles] [Locations] [Agent preferences]          |
|                                                                                  |
| Integration     | Status        | Last sync       | Scope              | Action   |
|-----------------+---------------+-----------------+--------------------+----------|
| Open Dental     | connected     | 4 minutes ago   | patients, claims   | Manage   |
| QuickBooks      | needs review  | not connected   | accounting sandbox | Connect  |
| Gusto demo      | preview       | not connected   | payroll reads      | Connect  |
| Sarvam          | ready         | live server key | LLM, STT, TTS      | Test     |
|                                                                                  |
| Users and roles table with Casbin-derived permissions                             |
+----------------------------------------------------------------------------------+
```

## Interactions

- Integration manage opens a detail sheet with environment, scopes, health, and last error.
- Role edits require owner permission.
- Agent preferences affect defaults, not safety gates.

## Data Requirements

- Connection state is server-side only.
- Secrets are never displayed in the browser.
