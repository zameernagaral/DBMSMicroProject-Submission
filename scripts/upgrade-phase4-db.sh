#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MYSQL_ARGS=(--default-character-set=utf8mb4)
[[ -n "${DB_HOST:-}" ]] && MYSQL_ARGS+=(--host="$DB_HOST")
[[ -n "${DB_PORT:-}" ]] && MYSQL_ARGS+=(--port="$DB_PORT")
[[ -n "${DB_USER:-}" ]] && MYSQL_ARGS+=(--user="$DB_USER")
if [[ -n "${DB_PASSWORD:-}" ]]; then MYSQL_PWD="$DB_PASSWORD"; export MYSQL_PWD; fi
mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/phase4_upgrade.sql"
mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/views.sql"
mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/procedures.sql"
mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/triggers.sql"
printf 'Phase 4 database features installed.\n'
