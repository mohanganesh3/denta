#!/usr/bin/env bash
set -euo pipefail

make up
sleep 8
make seed
uv run pytest
pnpm test
pnpm e2e
make eval
scripts/audit.sh
pnpm antislop
pnpm scan:secrets
pnpm build
scripts/deploy.sh --dry-run
make demo
