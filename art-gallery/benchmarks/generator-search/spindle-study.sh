#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mkdir -p "$root"/{spindle,spindleOld,spindleNew}
exec >>"$root/spindle/render.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 pids=()
 for i in 0 1 2 3; do node spindle-study.mjs "$i" & pids+=($!); done
 ok=yes
 for p in "${pids[@]}"; do wait "$p" || ok=no; done
 [[ ! -f "$root/STOP" ]] || exit 2
 if [[ $ok == yes ]] && "${PYTHON:-python3}" pair-report.py spindle spindleOld spindleNew 536819; then
  echo 'Verified 64 matched keys'
  exit 0
 fi
 echo "Failed, retry after $delay"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
