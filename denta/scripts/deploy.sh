#!/usr/bin/env bash
set -euo pipefail

target="${DEPLOY_TARGET:-local}"
dry_run=0
docker_config="${DOCKER_CONFIG:-/tmp/denta-docker-public}"
compose_binary="${COMPOSE_BINARY:-}"

if [ -z "$compose_binary" ] && [ -x "$HOME/.docker/cli-plugins/docker-compose" ]; then
  compose_binary="$HOME/.docker/cli-plugins/docker-compose"
fi

if [ -z "$compose_binary" ] && [ -x "/Applications/Docker.app/Contents/Resources/cli-plugins/docker-compose" ]; then
  compose_binary="/Applications/Docker.app/Contents/Resources/cli-plugins/docker-compose"
fi

for arg in "$@"; do
  case "$arg" in
    --dry-run)
      dry_run=1
      ;;
    --target=*)
      target="${arg#--target=}"
      ;;
    *)
      printf 'deploy: unknown argument %s\n' "$arg" >&2
      exit 2
      ;;
  esac
done

run() {
  if [ "$dry_run" -eq 1 ]; then
    printf '+'
    for part in "$@"; do
      printf ' %q' "$part"
    done
    printf '\n'
  else
    "$@"
  fi
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    printf 'deploy: missing command %s\n' "$1" >&2
    exit 1
  fi
}

require_env() {
  if [ -z "${!1:-}" ]; then
    printf 'deploy: missing environment variable %s\n' "$1" >&2
    exit 1
  fi
}

case "$target" in
  local)
    run mkdir -p "$docker_config"
    if [ -n "$compose_binary" ]; then
      run env DOCKER_CONFIG="$docker_config" "$compose_binary" up -d
    else
      run docker compose up -d
    fi
    run sh -c 'cd apps/api && uv run alembic upgrade head'
    run make seed
    run pnpm build
    ;;
  fly)
    require_command fly
    require_env FLY_APP_NAME
    require_env DATABASE_URL
    require_env REDIS_URL
    require_env JWT_SECRET
    require_env SARVAM_API_KEY
    run fly secrets set \
      DATABASE_URL="$DATABASE_URL" \
      REDIS_URL="$REDIS_URL" \
      JWT_SECRET="$JWT_SECRET" \
      SARVAM_API_KEY="$SARVAM_API_KEY" \
      --app "$FLY_APP_NAME"
    run fly deploy --app "$FLY_APP_NAME"
    ;;
  render)
    require_env RENDER_DEPLOY_HOOK
    run curl -fsS -X POST "$RENDER_DEPLOY_HOOK"
    ;;
  *)
    printf 'deploy: target must be local, fly, or render\n' >&2
    exit 2
    ;;
esac
