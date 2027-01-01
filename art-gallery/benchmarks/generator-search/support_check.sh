#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
exec >>"$root/support.log" 2>&1
trap 'exit 2' INT TERM
for v in "$@"; do
 delay=3
 while [[ ! -f "$root/STOP" ]]; do
  date
  if node support_check.mjs "$v" && test -s "$root/$v/support.json"; then break; fi
  [[ ! -f "$root/STOP" ]] || exit 2
  echo "Support check $v failed, retry in $delay"
  sleep "$delay"; delay=$((delay<96?delay*2:96))
 done
done
