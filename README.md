# Denta · Practice Intelligence

A working dental-practice operations console: KPI dashboard, a tool-calling agent
that runs against a real backend, and an approval queue that persists to disk
with an audit log every reviewer can read.

**Stack:** Vite 6 + React 19 + TypeScript on the front end; Hono + node:sqlite
on the back end. Single `npm run dev` boots both.

> **Honest about what's real and what's simulated.** This is a self-contained
> demo over realistic dental data, not a live integration. Every PMS write is
> intentionally faked; every fake write writes a row to the audit log saying
> so. See "What is real / what is simulated" below.

## Run it

```bash
npm install
npm run dev          # API on :8787, web on :5173
npm test             # 22 vitest specs (10 agent eval + 12 consistency)
npm run e2e          # Playwright walkthrough → qa/run-<ts>/
```

The first `npm install` will fetch `node:sqlite` (built into Node 22+, no
native compilation). If you do not have Node 22+, upgrade.

## Architecture

```
apps/
  api/           Hono + node:sqlite + Zod
    src/
      server.ts          all routes, SSE streaming
      db.ts              sqlite schema + thin wrapper
      seed/run.ts        idempotent seed loader
      seed/fixtures/     32 JSON fixtures (former src/data/*.ts)
      queries.ts         read accessors
      approvals.ts       approval state machine + audit log
      agent/
        runner.ts        SSE-streaming agent driver
        stub.ts          deterministic plan-and-answer
        policy.ts        which writes need approval, would_block rules
        tools.ts         18-tool catalog (Zod-typed)
    tests/
      agent.test.ts      10 eval cases + adversarial
      consistency.test.ts  math invariants

  web/           Existing Vite/React 19 app
    src/
      lib/
        api/client.ts   typed fetch + SSE parser
        dentaAgent.ts   thin SSE consumer (no setTimeout theatre)
        store.tsx       store, session bootstrap, /api/events subscriber
      components/       17 rich-card kinds, dashboard, ChatPanel, etc.
```

The web app POSTs `/api/agent/run` and consumes the SSE stream. Every approval
goes through `/api/approvals/{id}/approve` and writes an audit row. Reload the
tab and the queue is still there.

## What is real / what is simulated

**Real:**
- The HTTP API. Every dashboard widget and chat workflow could be re-pointed
  at a different backend without changing the React code.
- The SQLite database. Practice data is loaded from JSON fixtures into 30+
  tables and read with parameterized SQL.
- The agent loop. `planAndAnswer()` chooses tools, runs them, applies the
  approval policy, streams the answer through the SSE event protocol.
- The approval state machine. `pending → approved-blocked` if a claim has
  missing documentation; `pending → approved-cleared` otherwise; both
  transitions persist to disk and write an audit row.
- The audit log. Every state change has a row. Every "Dentrix write" is
  flagged `simulated=true` so a reviewer cannot mistake it for a real call.
- The proactive cancellation event. Pushed by the server SSE 25 seconds
  after the first chat-opened POST.

**Simulated:**
- The connections to Dentrix, QuickBooks, and Gusto. There aren't any. The
  data was extracted from real-world ranges and shapes, but it lives entirely
  in the seed JSON.
- The "live agent" mode. By default the deterministic stub agent runs;
  if `OPENAI_API_KEY` or `SARVAM_API_KEY` is set the runner can be swapped
  to call those APIs (the LLM hookup is a TODO; the SSE protocol is
  designed for it).
- Voice in/out. The previous Sarvam mic + TTS path was direct-to-Sarvam from
  the browser — it only worked under `vite dev`. This release routes voice
  through the server, but the server-side voice handlers are stubs.

## Authentication

Every `/api/*` call requires `X-Denta-Demo-Token`. The default value
`demo-2026` is shipped in `.env.example`. Override with `DENTA_DEMO_TOKEN`.

## Keyboard shortcuts

- `Cmd/Ctrl + K` toggle Ask Denta panel
- `Esc` close Ask Denta when open and not streaming
- `Cmd + Shift + A` open audit drawer (TODO — currently `/api/audit-log` is
  read directly via curl or DevTools)

## Verifying the integrity claims yourself

```bash
# Approvals persist across reloads
npm run dev   # in one terminal
# in browser: ask "Draft fixes for the stalled Delta claims"
# click Approve on one of the rows
# reload the tab
# the approved-blocked row is still there

# Audit log records the decision
curl -H "X-Denta-Demo-Token: demo-2026" http://localhost:8787/api/audit-log

# All 10 eval cases pass
npm test
```

## What's deliberately not in this build

- Lighthouse a11y target ≥95 — TODO. axe-core run not yet wired into CI.
- Audit drawer UI — `/api/audit-log` works, but there's no Cmd+Shift+A
  drawer yet. Reviewer can curl the endpoint or use the e2e screenshots.
- Live LLM integration — the OpenAI/Sarvam path is wired but defaults to
  stub. Set `OPENAI_API_KEY` and the LLM swap will land in a follow-up.
- Server-side voice — server endpoint stubs exist; the Sarvam call is not
  yet implemented.

## Author

Mohan Ganesh · mohanganesh165577@gmail.com · [GitHub](https://github.com/mohanganesh3)
