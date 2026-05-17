# Dental Platform Rebuild Agent Contract

## Mission

Rebuild the dental practice AI agent platform from the foundation. The demo passes only when a practicing dentist can open it before the first patient, understand practice health quickly, ask one question, approve one staged action, and never see developer telemetry, frozen controls, fake progress, or raw tool traces.

## Session Start Protocol

Before production edits in each session:
- Read `PROGRESS.md`.
- Run `git log --oneline -10`.
- Read `CHANGELOG.md`.
- Start or verify the API server. If startup crashes because the port is already used, verify `/api/health` on the active server before proceeding.
- Resume from the exact checkpoint in `PROGRESS.md`.

## Engineering Laws

1. No regex or fragile string parsing in agent decision logic.
2. LLM or trusted UI context produces typed intent; graph routes on typed fields.
3. Every tool-facing workflow returns typed view models, not raw text or JSON strings.
4. Human-in-the-loop state is durable, idempotent, and visibly resumable.
5. Dentist-facing SSE contains only typed `status`, `card`, `approval_needed`, `answer`, and `error` events.
6. Workflows are bounded and deterministic with terminal edges; no iteration-cap UX.
7. Independent source reads run in parallel by default.

## Implementation Order

1. Schema layer.
2. Graph/checkpoint/telemetry layer.
3. API layer.
4. Frontend drawer, ambient action bar, approval overlay, typed cards, and voice states.
5. Browser, API, e2e, visual, and compliance verification.

## Completion Definition

The final browser scenario must show Moneyball metrics, no developer artifacts, a compact Ask Denta drawer, typed workflow cards, optimistic approval release, no `NaN`, no frozen buttons, and no raw tool or iteration text.
