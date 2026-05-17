STATUS: GOAL 4 IN PROGRESS
Last compaction: never
Last commit: c33dd7f
Data gaps: (none)
Open blockers: (none)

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

---

GOAL 3 — Deterministic seeded dental dataset  : DONE @ c33dd7f
- code: data/cdt-2026.csv; data/seed/{dentalgen.py,__main__.py,tests}; apps/api/src/denta_api/models.py; docs/ADR/cdt-data-source.md
- tests: data/seed/tests/test_dentalgen.py; apps/api/tests/test_auth.py; apps/web/e2e/{auth,marketing,scaffold}.spec.ts
- pnpm test: 4 passed
- uv run pytest: 17 passed
- pnpm e2e: 16 passed
- make seed: green; seed 42 wrote 2 tenants, 14 providers, 3,500 patients, 16,000 appointments, 19,153 procedures, 1,000 claims, 12,000 notes
- alembic: baseline upgrade green against a fresh SQLite database
- pnpm build: green, 23 static pages generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: docs/test-evidence/goal-3/seed-summary.json
- notes: Replaced the header-only CDT file with an operator-approved 100-code public-reference subset, documented the licensing path, and added byte-identical dump invariants.
