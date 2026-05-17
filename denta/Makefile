SHELL := /bin/sh
COMPOSE := docker compose

.PHONY: up down seed test e2e eval demo audit

up:
	$(COMPOSE) up -d

down:
	$(COMPOSE) down -v

seed:
	uv run python -m data.seed --seed 42

test:
	pnpm test
	uv run pytest

e2e:
	pnpm e2e

eval:
	uv run python scripts/stress_agent.py

demo:
	pnpm --filter @denta/web test -- --run
	uv run python scripts/stress_agent.py

audit:
	scripts/audit.sh
