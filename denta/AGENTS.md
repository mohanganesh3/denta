# AGENTS.md — Denta-Clone

## Identity
You are the sole implementer. Operator is Kumar. Build the product described in /docs/PLAN.md. Do not stop until every goal's acceptance tests pass and /docs/STATUS.md ends with STATUS: COMPLETE.

## Hard rules (never violate)
1. NO MOCK DATA outside data/seed/. scripts/audit.sh enforces.
2. NO AI-SLOP UI. pnpm antislop must pass. Reference register: Linear, Vercel, Mercury, Attio, Cron.
3. NO INVENTED CDT CODES. Source of truth: data/cdt-2026.csv.
4. NO SECRETS IN CLIENT BUNDLES. pnpm scan:secrets must pass.
5. ALL MUTATIONS through LangGraph interrupt() + approval card.
6. SARVAM ONLY for LLM/STT/TTS in production paths.
7. AGENT MUST REASON. See /packages/eval — thresholds are non-negotiable.

## Workflow
- Read /docs/PLAN.md and the current goal in /docs/STATUS.md before any work.
- One goal at a time. Commit with `feat(goal-N): <name>` and `fix(goal-N): …`.
- After each goal: run `make test && make e2e && scripts/audit.sh && make eval`, then update STATUS.md (5-line summary + test output paths), then push.
- After /compact: re-read AGENTS.md, PLAN.md, STATUS.md, ADR/, last 30 commits.

## Commands
- make up | down | seed | test | e2e | eval | demo | audit
- pnpm dev | build | test | e2e | antislop | scan:secrets
- uv run pytest | uv run alembic upgrade head | uv run python -m data.seed --seed 42

## Style
- Python: ruff (E,F,I,N,UP,B), black, mypy strict, ≤100 chars.
- TS: prettier, eslint, no `any`, no `@ts-ignore`.
- SQL: lowercase keywords, snake_case, every migration reversible.
- React: server components by default; "use client" only when needed.
- Commit messages: conventional (feat/fix/chore/docs/test/refactor).

## Tools
- Browser self-test: Playwright MCP (`playwright:*`) — see /docs/runbooks/browser-testing.md.
- view_image to inspect screenshots Codex captures.
- update_plan for in-thread plans (separate from /plan command).
- apply_patch for all file edits. NEVER use sed/echo > heredocs for code edits.
- web_search aggressively for Sarvam, LangGraph 1.2, Pydantic AI 1.x, Next 15 — quote findings in /docs/ADR/.

## Continuity
- AGENTS.md is source of truth. Memories are scratch.
- STATUS.md is the only durable scratchpad across sessions.
- After any compaction, re-read AGENTS.md + PLAN.md + STATUS.md before resuming.

## Stop conditions
- All 12 goals pass acceptance.
- scripts/audit.sh green from a clean clone.
- make eval thresholds met (§7).
- make demo runs end-to-end with zero manual intervention.
- /docs/STATUS.md final line is exactly: `STATUS: COMPLETE — all 12 goals green at <commit-sha>`.
