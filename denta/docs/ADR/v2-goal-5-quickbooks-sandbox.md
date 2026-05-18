# ADR: V2 Goal 5 QuickBooks Sandbox Client

## Status
Accepted for implementation; live sandbox verification is blocked until credentials are present

## Context
Goal 5 requires a real QuickBooks Online sandbox integration, not a seeded accounting stand-in.
Denta needs OAuth 2.0, dental entity mappings, and idempotent journal entry posting so later
ReportingAgent work can post daysheets and month-close entries only after HITL approval.

## References
Retrieval date: 2026-05-18.

- Intuit create-request docs:
  `https://developer.intuit.com/app/developer/qbo/docs/get-started/create-a-request`. Intuit
  documents the sandbox base URL `https://sandbox-quickbooks.api.intuit.com`, JSON request/response
  format, and `/v3/company/{realmId}/{entity}?minorversion=75` endpoint shape.
- Intuit minor-version docs:
  `https://developer.intuit.com/app/developer/qbo/docs/learn/explore-the-quickbooks-online-api/minor-versions`.
  Intuit documents that support for minor versions 1-74 ended on August 1, 2025 and that requests
  now default to minor version 75 when older values are supplied.
- Intuit OAuth 2.0 docs:
  `https://developer.intuit.com/app/developer/qbpayments/docs/develop/authentication-and-authorization/oauth-2.0`.
  Intuit documents user consent, authorization-code exchange, refresh tokens, and Bearer access
  tokens for API calls.
- Intuit request-id guidance:
  `https://blogs.intuit.com/2015/04/06/15346/` and
  `https://blogs.intuit.com/2018/09/10/quickbooks-online-api-best-practices/`. Intuit recommends
  sending `requestid` as a query parameter so replayed requests do not create duplicate
  transactions.

## Decision
Create `packages/qbo_client` with:

- `QuickBooksOAuthClient` for authorization URL generation, authorization-code exchange, and refresh
  token exchange.
- `QuickBooksClient` for Accounting API JSON calls against the sandbox or production base URL,
  always including `minorversion=75`.
- Typed Pydantic models for journal entries, journal entry lines, account refs, token responses, and
  report responses.
- Dental mapping helpers that create a balanced daysheet journal entry from production,
  collections, remaining receivables, and PPO write-offs.

Add `QuickBooksJournalEntryPost` rows in the API database. The posting service checks
`tenant_id + realm_id + request_id` before calling QuickBooks, sends the same `requestid` to QBO,
and stores the QBO `Id` plus `SyncToken` after success. Reusing the same request id returns the
stored row and does not make another API call.

## Live Verification Gap
The local `.env` currently has no `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REFRESH_TOKEN`, or
`QBO_REALM_ID`. Because the mission forbids fake capability, Goal 5 cannot honestly be marked green
until a real sandbox company is connected and one journal entry is created and verified in the QBO
UI. The implementation is ready for that credential drop-in.

## Consequences
Goal 10 can build the daysheet and month-close flow on a real idempotent poster. Until credentials
are supplied, the status log must keep Goal 5 blocked rather than claiming a live sandbox write.
