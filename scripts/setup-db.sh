#!/usr/bin/env bash
set -euo pipefail

# Run from any directory; credentials can be supplied through standard MySQL environment variables.
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MYSQL_ARGS=(--default-character-set=utf8mb4)
[[ -n "${DB_HOST:-}" ]] && MYSQL_ARGS+=(--host="$DB_HOST")
[[ -n "${DB_PORT:-}" ]] && MYSQL_ARGS+=(--port="$DB_PORT")
[[ -n "${DB_USER:-}" ]] && MYSQL_ARGS+=(--user="$DB_USER")
if [[ -n "${DB_PASSWORD:-}" ]]; then MYSQL_PWD="$DB_PASSWORD"; export MYSQL_PWD; fi

case "${1:-}" in
  "") ;;
  --reset)
    # Explicit opt-in because this drops the existing project database before rebuilding it.
    mysql "${MYSQL_ARGS[@]}" -e "DROP DATABASE IF EXISTS esports_management"
    ;;
  *) echo "Usage: $0 [--reset]" >&2; exit 2 ;;
esac

mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/schema.sql"
mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/views.sql"
mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/procedures.sql"
if ! mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/triggers.sql"; then
  cat >&2 <<'MESSAGE'
Could not create the MySQL triggers. If binary logging is enabled, run setup as a MySQL administrator with the required SUPER privilege, or ask the server administrator about log_bin_trust_function_creators. The database may now be partially initialized; rerun with --reset after resolving the privilege.
MESSAGE
  exit 1
fi
mysql "${MYSQL_ARGS[@]}" < "$PROJECT_DIR/database/seed.sql"
printf 'Database esports_management created and seeded.\n'
