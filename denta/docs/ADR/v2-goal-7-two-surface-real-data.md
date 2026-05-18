# ADR: V2 Goal 7 Two-Surface Product Data Boundary

## Status
Accepted

## Context
Goal 7 moves Denta v2 from authenticated shells and integration clients into the two working
product surfaces: Huddle View for Sara and Ops Cockpit for Marcus. The mission requires these
surfaces to render real source-bound values or explicit connection states, not authored practice
numbers inside the React tree.

## References
Retrieval date: 2026-05-18.

- Open Dental API setup: `https://www.opendental.com/site/apisetup.html`. It documents ODFHIR
  server-side credentials and the published test database.
- Open Dental API specification: `https://www.opendental.com/site/apispecification.html`. It
  documents JSON resources, endpoint shape, and `Limit`/`Offset` pagination.
- Gusto Embedded getting started:
  `https://docs.gusto.com/embedded-payroll/docs/getting-started`. It documents the demo API base
  used by the payroll preview gate.
- Internal dependency ADRs: `docs/ADR/v2-goal-4-open-dental-cache.md`,
  `docs/ADR/v2-goal-5-quickbooks-sandbox.md`, and
  `docs/ADR/v2-goal-6-gusto-preview.md`.

## Decision
Add a FastAPI surface endpoint at `/api/surfaces/huddle`. It reads today appointments through the
Open Dental cache service, then reads procedure logs, payments, and recalls through the typed Open
Dental client. The response includes `source_query` and `source_refs` for production, collections,
goal projection, recall candidates, and appointment rows.

Add Next proxy routes for `/api/surfaces/huddle` and `/api/payroll/preview`, keeping source
credentials on the FastAPI side. Huddle View and Ops Cockpit are client surfaces that render loading,
error, and ready states. They display API-derived values only; when upstream credentials are absent,
they show connection language rather than invented values.

Update the marketing homepage to show exactly two product-surface teasers: Huddle View and Ops
Cockpit. The teasers use bracketed source labels instead of numeric claims because the marketing
page itself does not have a live tenant context.

## Consequences
Huddle View can now be pointed at Open Dental test credentials and render appointments, production,
collections, and recall candidates with source refs. Ops Cockpit composes the KPI API and payroll
preview gate without implying Gusto or QBO write access. Goal 8 still must replace the older agent
router with the v2 LangGraph supervisor before any chat-with-data acceptance is marked green.
