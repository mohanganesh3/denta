# ADR: Goal 12 Observability, Deploy, Demo

## Status
Accepted

## Context
Goal 12 requires self-hosted observability, dashboards for agent and voice operations, a deploy
command, and a demo flow that runs without manual input.

## References
Retrieval date: 2026-05-17.

- OpenTelemetry Collector Docker docs:
  `https://opentelemetry.io/docs/collector/install/docker/`. The docs show adding the collector to
  Docker Compose with OTLP gRPC on `4317`, OTLP HTTP on `4318`, and a Prometheus exporter port.
- Grafana provisioning docs:
  `https://grafana.com/docs/grafana/latest/administration/provisioning/`. Grafana documents
  startup provisioning for data sources under `provisioning/datasources` and dashboards under
  `provisioning/dashboards`.
- Grafana provisioning tutorial:
  `https://grafana.com/tutorials/provision-dashboards-and-data-sources/`. The tutorial documents
  keeping dashboard and data source resources in version-controlled provisioning files.
- Langfuse self-hosting docs: `https://langfuse.com/self-hosting`. Langfuse documents Docker
  self-hosting for local and low-scale deployments and describes trace ingestion, Redis caching,
  and object storage in the self-hosted architecture.

## Decision
Run OpenTelemetry Collector, Prometheus, Grafana, and Langfuse in the local Compose stack. The
collector accepts OTLP on `4317` and `4318`, exposes metrics on `8889`, and Prometheus scrapes that
endpoint. Grafana provisions the Prometheus data source and a Denta Agent Observability dashboard
from checked-in files.

The dashboard tracks token counts, token spend in INR, agent run durations, voice first-audio time,
barge-in time, run status, and HITL decisions. The metrics are named for the production
instrumentation contract even when local CI has no live traffic.

`scripts/deploy.sh` is the one-command deploy entrypoint. It supports local Compose, Fly, and Render
hook deployments, checks required commands and environment variables, and supports `--dry-run` for
CI verification. `scripts/demo.py` creates a fresh deterministic seed, signs in through FastAPI,
runs KPI, chat, HITL approval, and voice-transcript paths, and writes evidence to
`docs/test-evidence/goal-12/demo-run.json`.

## Consequences
The demo can be exercised from a cold local process without depending on a human browser session.
Operators get a clear path from local observability to hosted deployment without placing Sarvam or
JWT secrets into the browser bundle.
