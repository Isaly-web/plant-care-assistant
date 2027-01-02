# Shared by the scripts/db/verify-*.sh scripts. Source it after setting DB (the throw-away database
# name) and EXPECTED_CHECKS. It refuses to run against anything but a local server and never reads
# DATABASE_URL or SUPABASE_* variables, so a script cannot touch a real Supabase project.
# shellcheck shell=bash

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
HOST="${PGHOST:-}"
case "$HOST" in
  /* | localhost | 127.0.0.1 | ::1) ;;
  *)
    echo "refusing to run: PGHOST must be a local server (socket path, localhost, 127.0.0.1 or ::1), got '${HOST:-<unset>}'" >&2
    exit 2
    ;;
esac
unset DATABASE_URL SUPABASE_DB_URL SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY

FAILURES=0
CHECKS=0

PSQL=(psql -X -q -At -v ON_ERROR_STOP=1)
admin() { "${PSQL[@]}" -d postgres "$@"; }
db() { "${PSQL[@]}" -d "$DB" "$@"; }

cleanup() { admin -c "drop database if exists \"$DB\" with (force)" >/dev/null 2>&1 || true; }
trap cleanup EXIT

check() { # label, expected, actual
  CHECKS=$((CHECKS + 1))
  if [ "$2" = "$3" ]; then
    printf '  ok    %s\n' "$1"
  else
    printf '  FAIL  %s\n          expected: %s\n          actual:   %s\n' "$1" "$2" "$3"
    FAILURES=$((FAILURES + 1))
  fi
}

# Runs SQL as a role. For authenticated, $2 is the user id (auth.uid()).
as_role() { # role, uid, sql
  # The first line is set_config's result; an error keeps all its lines so grep can find it.
  db -c "set role $1; select set_config('request.jwt.claim.sub', '$2', false);" -c "$3" 2>&1 | tail -n +2
}
service() { as_role service_role "" "$1"; }

# Creates the database and replays the whole migration history on top of the Supabase stubs.
create_db() {
  admin -c "create database \"$DB\"" >/dev/null || exit 1
  db -f "$ROOT/scripts/db/supabase-stubs.sql" >/dev/null || exit 1
  local f
  for f in "$ROOT"/supabase/migrations/*.sql; do
    db -f "$f" >/dev/null 2>&1 || { echo "migration failed: $f" >&2; db -f "$f"; exit 1; }
  done
}

# Ends the run: fails unless exactly EXPECTED_CHECKS checks ran and all passed. A check that is
# deleted or skipped must not go unnoticed.
finish_run() {
  echo
  if [ "$CHECKS" -ne "$EXPECTED_CHECKS" ]; then
    echo "FAILED: $CHECKS checks ran, expected $EXPECTED_CHECKS" >&2
    exit 1
  fi
  if [ "$FAILURES" -ne 0 ]; then
    echo "FAILED: $FAILURES of $CHECKS checks" >&2
    exit 1
  fi
  echo "All $CHECKS checks passed."
}
