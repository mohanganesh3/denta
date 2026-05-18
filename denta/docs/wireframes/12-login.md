# 12 - Login

## Purpose

The login page is quiet and trustworthy. It should not feel like marketing.

## Wireframe

```text
+--------------------------------------------+
|                                            |
|                 Denta                      |
|        Practice intelligence               |
|                                            |
| +----------------------------------------+ |
| | Email                                  | |
| | [owner@practice.com                 ]  | |
| | Password                               | |
| | [                                  ]  | |
| | [Sign in]                              | |
| |                                        | |
| | Source-bound demo credentials are      | |
| | shown only in local development.       | |
| +----------------------------------------+ |
|                                            |
+--------------------------------------------+
```

## Interactions

- Form posts to the server auth route and preserves the current host.
- Errors are inline and specific.
- No social login, illustration, feature pitch, or carousel.

## Data Requirements

- Auth uses server-side credentials exchange.
- JWT and refresh cookies are HttpOnly.
