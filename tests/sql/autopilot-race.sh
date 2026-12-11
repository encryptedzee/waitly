#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sql(){ psql -X -qAt -v ON_ERROR_STOP=1 -c "$1"; }
sql "SELECT waitly_run_monitor('00000000-0000-4000-8000-0000000000b1')" >"$tmp/a" & a=$!
sql "SELECT waitly_run_monitor('00000000-0000-4000-8000-0000000000b1')" >"$tmp/b" & b=$!
wait "$a"; wait "$b"
test "$(sort "$tmp/a" "$tmp/b" | paste -sd, -)" = "completed,not_due"
test "$(sql "SELECT count(*) FROM waitly_monitor_runs WHERE assignment_id='00000000-0000-4000-8000-0000000000b1'")" = "1"
echo "Concurrent Autopilot run deduplication passed."
