#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

settings=.env.evaluation.local
if [[ ! -e "$settings" ]]; then
  umask 077
  temporary_settings=$(mktemp .env.evaluation.XXXXXX.local)
  trap 'rm -f "$temporary_settings"' EXIT
  {
    for key in POSTGRES_PASSWORD JWT_ACCESS_SECRET JWT_REFRESH_SECRET ENCRYPTION_KEY INTELLIGENCE_SERVICE_TOKEN; do
      printf '%s=%s\n' "$key" "$(openssl rand -hex 32)"
    done
    printf 'EVALUATION_PASSWORD=%s\n' "$(openssl rand -hex 12)"
    printf 'APP_PORT=8081\nAPP_BIND_ADDRESS=127.0.0.1\nENABLE_EVALUATION_DATA=true\n'
  } > "$temporary_settings"
  mv -n "$temporary_settings" "$settings"
fi

stack=(docker compose --env-file "$settings" -p mednex-evaluation)
"${stack[@]}" up --build --wait -d
password=$(sed -n 's/^EVALUATION_PASSWORD=//p' "$settings")
printf '%s' "$password" | "${stack[@]}" exec -T api node src/seed-evaluation.js
port=$(sed -n 's/^APP_PORT=//p' "$settings")
printf '\nMedNex evaluation: http://localhost:%s\n' "${APP_PORT:-$port}"
printf 'Use EVALUATION_PASSWORD in %s to sign in.\n' "$settings"
