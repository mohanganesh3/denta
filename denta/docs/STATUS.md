STATUS: GOAL 3 BLOCKED — independent Goal 6 complete
Last compaction: never
Last commit: 1ff4230
Data gaps: CDT 2026 CSV has no rows; authoritative `data/cdt-2026.csv` required before seeded procedures and claims can be generated.
Open blockers: Goal 3 cannot pass without CDT rows.

---

GOAL 1 — Scaffold + AGENTS.md + CI  : DONE @ b76e60c
- code: denta/{AGENTS.md,Makefile,docker-compose.yml,apps,packages,data,scripts,infra,.github}
- tests: apps/web/e2e/scaffold.spec.ts; apps/web/tests/smoke.test.ts; apps/api/tests/test_health.py; packages/*/tests
- pnpm test: 4 passed
- uv run pytest: 2 passed
- pnpm e2e: 1 passed
- make up/down: green (Postgres, Redis, MinIO, Langfuse running; then clean down)
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-1/home.png
- notes: Scaffolded pnpm+uv monorepo, CI, compose, audit, and browser smoke evidence.

---

GOAL 2 — Auth + RBAC + multi-tenant skeleton  : DONE @ 8ec5505
- code: apps/api/src/denta_api/{models.py,routes,security.py,rbac.py,database.py}; apps/api/migrations/versions/0001_goal_2_baseline.py; apps/web/app/login/page.tsx
- tests: apps/api/tests/test_auth.py; apps/web/e2e/auth.spec.ts
- pnpm test: 4 passed
- uv run pytest: 15 passed
- pnpm e2e: 2 passed
- alembic: baseline upgrade green against a fresh SQLite database
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-2/login.png
- notes: Added Argon2id login, JWT refresh cookie, Casbin role checks, tenant-scoped claim authorization, and a login route.

---

GOAL 3 — Deterministic seeded dental dataset  : BLOCKED @ 50f7e59
- code: no seed rows written
- tests: `wc -l data/cdt-2026.csv` shows header-only source
- pnpm test: not rerun for blocked data gap
- uv run pytest: not rerun for blocked data gap
- pnpm e2e: not rerun for blocked data gap
- scripts/audit.sh: last green in Goal 2 loop
- pnpm antislop: last green in Goal 2 loop
- pnpm scan:secrets: last green in Goal 2 loop
- evidence: docs/ADR/0002-cdt-2026-data-gap.md
- notes: Official/public sources confirm CDT descriptors are licensed; I did not fabricate code descriptors or copy prior demo data.

---

GOAL 6 — Marketing site  : DONE @ 1ff4230
- code: apps/web/app/{page.tsx,marketing-content.ts,marketing-components.tsx,products/[slug],pricing,about,team,careers,blog,legal,style}; apps/web/e2e/marketing.spec.ts
- tests: apps/web/e2e/marketing.spec.ts
- pnpm test: 4 passed
- uv run pytest: 15 passed
- pnpm e2e: 16 passed
- pnpm build: green, 23 static pages generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-6/home.png
- notes: Added marketing, product, pricing, team, careers, blog, legal, and style routes with crawler checks for links, copy, and forbidden classes.
