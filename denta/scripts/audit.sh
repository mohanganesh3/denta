#!/usr/bin/env bash
set -euo pipefail

scan_targets=(
  "apps"
  "packages"
  "scripts"
  "infra"
)

if command -v rg >/dev/null 2>&1; then
  rg -n -i 'mock|fake|lorem|TODO: remove|placeholder|sample-data|dummy' \
    "${scan_targets[@]}" \
    -g '!data/seed/**' \
    -g '!**/__fixtures__/**' \
    -g '!scripts/audit.sh' \
    -g '!scripts/antislop.ts' \
    -g '!node_modules/**' \
    -g '!.next/**' \
    -g '!**/storybook-static/**' \
    -g '!dist/**' \
    -g '!*.tsbuildinfo' && {
      echo "audit: forbidden development artifacts found"
      exit 1
    }

  rg -n -i 'fixture' \
    "${scan_targets[@]}" \
    -g '!data/seed/**' \
    -g '!**/__fixtures__/**' \
    -g '!scripts/audit.sh' \
    -g '!node_modules/**' \
    -g '!.next/**' \
    -g '!**/storybook-static/**' \
    -g '!dist/**' \
    -g '!*.tsbuildinfo' | rg -v '__fixtures__' && {
      echo "audit: forbidden fixture reference found"
      exit 1
    }
else
  echo "audit: ripgrep is required"
  exit 1
fi

pnpm antislop
pnpm scan:secrets

echo "audit: green"
