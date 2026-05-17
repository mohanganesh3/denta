SHELL := /bin/sh
COMPOSE_PLUGIN := $(firstword $(wildcard $(HOME)/.docker/cli-plugins/docker-compose /Applications/Docker.app/Contents/Resources/cli-plugins/docker-compose))
COMPOSE := $(if $(COMPOSE_PLUGIN),$(COMPOSE_PLUGIN),docker compose)
DOCKER_CONFIG := $(if $(DOCKER_CONFIG),$(DOCKER_CONFIG),/tmp/denta-docker-public)
COMPOSE_ENV := $(if $(COMPOSE_PLUGIN),DOCKER_CONFIG=$(DOCKER_CONFIG),)

.PHONY: up down seed test e2e eval demo audit

up:
	mkdir -p $(DOCKER_CONFIG)
	$(COMPOSE_ENV) $(COMPOSE) up -d

down:
	mkdir -p $(DOCKER_CONFIG)
	$(COMPOSE_ENV) $(COMPOSE) down -v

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
	uv run python scripts/demo.py
	pnpm --filter @denta/web test -- --run
	uv run python scripts/stress_agent.py

audit:
	scripts/audit.sh
