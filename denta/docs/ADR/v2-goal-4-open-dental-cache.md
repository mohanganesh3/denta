# ADR: V2 Goal 4 Open Dental Client and Cache

## Status
Accepted

## Context
Goal 4 moves v2 from seeded-only reads toward the real Open Dental API. The product must feel
instant even though the free developer tier is intentionally slow, so Open Dental calls need a typed
client, a throttle-aware boundary, and a Postgres cache the UI and later agents can query.

## References
Retrieval date: 2026-05-18.

- Open Dental API setup: `https://www.opendental.com/site/apisetup.html`. It documents the public
  developer setup, the test database, and the `Authorization: ODFHIR {DeveloperKey}/{CustomerKey}`
  header shape.
- Open Dental API specification: `https://www.opendental.com/site/apispecification.html`. It
  documents the versioned REST base, query parameters, JSON response shape, and `Limit`/`Offset`
  pagination behavior.
- Open Dental API Subscriptions: `https://www.opendental.com/site/apisubscriptions.html`. It
  documents Subscriptions with `WatchTable`, `PollingSeconds`, `EndPointUrl`, and delivery retries.
- Open Dental API permissions page: `https://www.opendental.com/site/apipermissions.html`. It
  documents permission tiers and throttling expectations for developer access.

## Decision
Create `packages/opendental_client` as a Python workspace package. It exposes a single async
`OpenDentalClient` with Pydantic v2 models for the required Open Dental resources and typed methods
for patients, appointments, Slots, SlotsWebSched, procedure logs, procedure codes, claims,
claimprocs, recalls, payments, insurance plans, carriers, providers, operatories, appointment
types, family insurance, and subscriptions.

The client sends the ODFHIR header only server-side, paginates with `Limit=100` and `Offset`, applies
a configurable minimum request interval, and retries `429` responses with bounded backoff and small
jitter.

Add `od_patients`, `od_appointments`, `od_procedurelogs`, `od_claims`, and `od_claimprocs` tables.
Each row stores tenant, a non-secret customer-key fingerprint, Open Dental resource id, parsed
lookup columns, raw JSON payload, content hash, `fetched_at`, `expires_at`, and invalidation time.
Appointments use a sixty-second TTL, patients use twenty-four hours, and claim-oriented rows use
five minutes.

Expose `/api/practices/{practice_id}/appointments?date=YYYY-MM-DD`. A live read writes the cache and
returns the same JSON shape that a warm-cache read returns. A webhook endpoint records the
subscription payload and invalidates appointment rows for the tenant.

## Consequences
The Huddle View and later SchedulingAgent can read Open Dental appointments without waiting on the
upstream API on every user interaction. CI can verify the cache contract through typed transports
without shipping invented practice data in product paths. Real deployments only need server-side
Open Dental environment variables; the browser never receives the developer key or customer key.
