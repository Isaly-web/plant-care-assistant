#!/usr/bin/env bash
# Verifies the AI usage ledger (supabase/migrations/20270101190000_ai_usage_ledger.sql) against a
# real PostgreSQL server (Isaly App Foundation, "AI usage and quotas"): concurrent reservations never
# take more places than the user's allowance or the app-wide budget has, failed and expired calls
# and earlier months do not count, a request id is used once, and the ledger is server-only.
#
#   PGHOST=/var/run/postgresql PGUSER=postgres scripts/db/verify-ai-usage.sh
#
# Throw-away database, local server only: see scripts/db/lib.sh.
set -uo pipefail

DB="ai_usage_verify_$$"
# Update together with any added or removed check.
EXPECTED_CHECKS=20
# shellcheck source=scripts/db/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

U1=11111111-1111-1111-1111-111111111111
U2=22222222-2222-2222-2222-222222222222
PARALLEL=20

reserve() { # user id, feature, limit, global limit, [request id]
  local id="gen_random_uuid()"
  [ -n "${5:-}" ] && id="'$5'"
  service "select r->>'result' from plant_care.reserve_ai_call($id, '$1', '$2', 'beta', $3, $4) r"
}
# Opens PARALLEL connections that all wait for one lock, then releases it so they reserve at once.
# Prints "<ok> <refused>".
race() { # user id, feature, limit, global limit
  local out holder i pids=()
  out="$(mktemp -d)"
  db -c "begin; lock table plant_care.ai_usage in access exclusive mode; select pg_sleep(2); commit" >/dev/null &
  holder=$!
  sleep 0.5
  for i in $(seq "$PARALLEL"); do
    reserve "$1" "$2" "$3" "$4" >"$out/$i" &
    pids+=("$!")
  done
  wait "$holder" "${pids[@]}"
  echo "$(cat "$out"/* | grep -c '^ok$') $(cat "$out"/* | grep -cE '^(used_up|global_budget)$')"
  rm -rf "$out"
}
clear_ledger() { service "delete from plant_care.ai_usage" >/dev/null; }

create_db
db -c "insert into auth.users (id, email) values ('$U1', 'a@example.test'), ('$U2', 'b@example.test')" >/dev/null

echo "Concurrent requests"
check "$PARALLEL at once with an allowance of 5: 5 go through" "5 15" "$(race $U1 plant_identification 5 1000)"
check "exactly 5 are in the ledger" "5" \
  "$(service "select count(*) from plant_care.ai_usage where user_id = '$U1'")"
clear_ledger
check "$PARALLEL at once with an app-wide budget of 7: 7 go through" "7 13" "$(race $U1 plant_identification 100 7)"
clear_ledger

echo "What counts"
check "the last place can be taken" "ok" "$(reserve $U1 plant_diagnosis 1 1000)"
check "a used-up allowance is refused" "used_up" "$(reserve $U1 plant_diagnosis 1 1000)"
check "another feature has its own allowance" "ok" "$(reserve $U1 plant_identification 1 1000)"
check "another user has their own allowance" "ok" "$(reserve $U2 plant_diagnosis 1 1000)"
service "update plant_care.ai_usage set status = 'failed' where user_id = '$U1' and feature = 'plant_diagnosis'" >/dev/null
check "a failed call gives its place back" "ok" "$(reserve $U1 plant_diagnosis 1 1000)"
service "update plant_care.ai_usage set created_at = now() - interval '6 minutes' where status = 'reserved' and user_id = '$U1'" >/dev/null
check "an abandoned reservation expires" "ok" "$(reserve $U1 plant_diagnosis 1 1000)"
service "update plant_care.ai_usage set status = 'succeeded', created_at = date_trunc('month', now(), 'UTC') - interval '1 second' where user_id = '$U1' and status = 'reserved'" >/dev/null
check "last month's calls do not count this month" "ok" "$(reserve $U1 plant_diagnosis 1 1000)"
ID=99999999-9999-9999-9999-999999999999
reserve $U2 plant_identification 10 1000 $ID >/dev/null
check "a request id is only used once" "duplicate" "$(reserve $U2 plant_identification 10 1000 $ID)"

echo "Privileges and drift check"
check "a user cannot read the ledger" "permission denied" \
  "$(as_role authenticated $U1 "select count(*) from plant_care.ai_usage" | grep -o 'permission denied')"
check "a user cannot reserve calls directly" "permission denied" \
  "$(as_role authenticated $U1 "select plant_care.reserve_ai_call(gen_random_uuid(), '$U1', 'x', 'pro', 9, 9)" | grep -o 'permission denied')"
check "the drift check passes" "t" "$(db -f "$ROOT/supabase/checks/20270101190000_ai_usage_ledger.sql")"

echo "Usage view and deletion"
service "delete from plant_care.ai_usage" >/dev/null
reserve $U1 plant_identification 5 1000 >/dev/null
reserve $U2 plant_identification 5 1000 >/dev/null
check "a user sees only their own calls" "1" \
  "$(as_role authenticated $U1 "select sum(calls) from plant_care.get_my_ai_usage(date_trunc('month', now()))")"
service "update plant_care.ai_usage set status = 'failed', attempts = 2, error_reason = 'timeout' where user_id = '$U1'" >/dev/null
check "a failed call sent twice takes two places in the app-wide budget" "global_budget" \
  "$(reserve $U1 plant_diagnosis 5 3)"
service "update plant_care.ai_usage set error_reason = 'missing_api_key' where user_id = '$U1'" >/dev/null
check "a call stopped by a missing key takes none" "ok" "$(reserve $U1 plant_diagnosis 5 3)"
as_role authenticated $U1 "select plant_care.delete_account_app_data()" >/dev/null
check "deleting the user's data removes their usage and nobody else's" "0 1" \
  "$(service "select count(*) filter (where user_id = '$U1') || ' ' || count(*) filter (where user_id = '$U2') from plant_care.ai_usage")"

echo "Rollback"
db -f "$ROOT/docs/ai-usage-ledger-rollback.sql" >/dev/null
check "the rollback removes the ledger" "f" "$(db -f "$ROOT/supabase/checks/20270101190000_ai_usage_ledger.sql")"
check "deleting data still works after it" "" \
  "$(as_role authenticated $U1 "select plant_care.delete_account_app_data()" | grep -i error)"

finish_run
