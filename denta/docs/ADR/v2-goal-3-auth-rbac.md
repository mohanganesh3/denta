# ADR: V2 Goal 3 Auth and RBAC Boundary

## Status
Accepted

## Context
V2 Goal 3 requires the authentication skeleton to survive only where it is tested, tenant-scoped,
and clean under the v2 antislop bar. The FastAPI Argon2/JWT path already had focused API tests, but
the v2 web contract requires Auth.js v5 tenant scoping and a checked-in Casbin policy file.

Auth.js documents the Next.js v5 pattern as a root `auth.ts` exporting `auth` and `handlers`, with
the app route importing `handlers` from that file. Retrieval date: 2026-05-18.

## Decision
Keep the tested FastAPI login, refresh, and `me` endpoints as the API source of identity. Add
Auth.js v5 Credentials on the web side, where `authorize()` exchanges credentials for the FastAPI
access token and immediately calls `/api/auth/me` to bind `id`, `tenantId`, and roles into the
server-side JWT session.

Move Casbin policy from inline tuples to `casbin_model.conf` and `casbin_policy.csv`. Use exact
action matching instead of pattern action matching, so roles grant only enumerated actions.

Reject access tokens whose signed tenant claim differs from the current user row. Runtime permission
checks continue to load roles from the database, not from untrusted client input.

## Consequences
Product route handlers can proxy API calls using a server-held session token without exposing
secrets to the browser. Cross-tenant reads and writes fail at the dependency boundary and at the
resource query boundary. Goal 8 must still replace the old read-only agent's deterministic routing
with the v2 LangGraph supervisor before agent acceptance.
