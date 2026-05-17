# Denta-Clone

Production-grade clone of Denta's dental-practice analytics, agent, and voice workflows.

## Architecture

```text
Next.js 15 app
  -> FastAPI gateway
  -> SQLAlchemy models, Casbin RBAC, Alembic migrations
  -> Postgres 17 with pgvector, Redis, MinIO
  -> LangGraph agent with Pydantic AI tool contracts
  -> Sarvam server-side chat, STT, and TTS proxies
  -> OpenTelemetry Collector, Prometheus, Grafana, Langfuse
```

## First Commands

```sh
pnpm install
uv sync --all-packages
make up
make seed
make test
make audit
make demo
make down
```

Local consoles:

- Web app: `http://localhost:3000`
- Langfuse: `http://localhost:3001`
- Grafana: `http://localhost:3002`
- Prometheus: `http://localhost:9090`
- MinIO: `http://localhost:9001`

Deployment starts with `scripts/deploy.sh --target=local|fly|render`. Use `--dry-run` in CI or
before setting hosted credentials.

The durable plan lives in `docs/PLAN.md`; current progress lives in `docs/STATUS.md`.
