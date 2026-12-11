#!/usr/bin/env bash
set -euo pipefail
# CI service database only; no production URL or credentials.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sql() { psql -X -qAt -v ON_ERROR_STOP=1 -c "$1"; }
sql "SELECT waitly_take_research('neon:race-research','responses')" >"$tmp/r1" & a=$!
sql "SELECT waitly_take_research('neon:race-research','responses')" >"$tmp/r2" & b=$!
wait "$a"; wait "$b"
test "$(sort "$tmp/r1" "$tmp/r2" | paste -sd, -)" = "f,t"
test "$(sql "SELECT used FROM waitly_research_usage_monthly WHERE owner_uid='neon:race-research' AND metric='responses'")" = "100"
sql "SELECT waitly_reserve_spend('neon:race-spend','00000000-0000-4000-8000-000000000001',80)" >"$tmp/s1" & a=$!
sql "SELECT waitly_reserve_spend('neon:race-spend','00000000-0000-4000-8000-000000000002',80)" >"$tmp/s2" & b=$!
wait "$a"; wait "$b"
test "$(sort "$tmp/s1" "$tmp/s2" | paste -sd, -)" = "limit,reserved"
test "$(sql "SELECT reserved_micros FROM waitly_spend_budgets WHERE owner_uid='neon:race-spend'")" = "80"
echo "Concurrent research quota and spend cap passed."
