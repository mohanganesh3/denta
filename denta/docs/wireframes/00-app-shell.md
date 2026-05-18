# 00 - App Shell

## Purpose

The shell is the stable workbench for every authenticated product page. It makes Denta feel like an
operations system, not a set of disconnected pages.

## Desktop Wireframe

```text
+----------------------------------------------------------------------------------+
| Denta        Location: North Park Dental     [Command K]   Alerts   Sara Chen     |
+------------+------------------------------------------------------+--------------+
| NAV 200px  | Breadcrumb / Current page                            | COPILOT 360px |
|            |                                                      |              |
| Dashboard  | +--------------------------------------------------+ | Denta AI     |
| Schedule   | |                                                  | | context line |
| Patients   | | Main content, max 1200px                         | |              |
| Claims     | | Role-specific and page-specific                  | | Stream       |
| Recall     | |                                                  | | Tool cards   |
| Reports    | +--------------------------------------------------+ | HITL cards   |
| Inventory  |                                                      | Citations    |
| Payroll    |                                                      |              |
| Voice      |                                                      | Voice mode   |
| Settings   |                                                      | Input        |
+------------+------------------------------------------------------+--------------+
| Open Dental: connected  QuickBooks: review needed  Sarvam: ready  Agent: idle     |
+----------------------------------------------------------------------------------+
```

## Mobile Wireframe

```text
+--------------------------------------+
| Denta        [Command K]   Sara       |
+--------------------------------------+
| Breadcrumb / Current page            |
|                                      |
| Main content                         |
|                                      |
|                                      |
+--------------------------------------+
| Bottom nav: Dash Schedule Claims AI  |
+--------------------------------------+
| Copilot opens as full-height drawer  |
+--------------------------------------+
```

## Interaction Rules

- Left nav is 200px, collapsible to 56px icon-only. Active item uses accent background and a
  visible left rail, not bold text alone.
- Main content is fluid but never wider than 1200px; dense tables can use full available width.
- Copilot is 360px fixed on desktop, collapsible to a 48px icon rail, and opens with Command K.
- Status bar is always visible on desktop and becomes a connection chip row on mobile.
- No floating chat bubble exists anywhere in the product.

## Data Requirements

- Location selector loads tenant-scoped locations from Open Dental cache.
- Connection status reads server-side integration health only.
- User avatar and roles load from the authenticated `/api/auth/me` path.
