#!/usr/bin/env bash
set -euo pipefail

scan_targets=(
  "apps"
  "packages"
  "scripts"
  "infra"
)

if command -v rg >/dev/null 2>&1; then
  rg -n -i 'mock|fake|lorem|fixture|TODO: remove|placeholder|sample-data|dummy' \
    "${scan_targets[@]}" \
    -g '!data/seed/**' \
    -g '!scripts/audit.sh' \
    -g '!scripts/antislop.ts' \
    -g '!node_modules/**' \
    -g '!.next/**' \
    -g '!dist/**' \
    -g '!*.tsbuildinfo' && {
      echo "audit: forbidden development artifacts found"
      exit 1
    }
else
  echo "audit: ripgrep is required"
  exit 1
fi

pnpm antislop
pnpm scan:secrets

echo "audit: green"
