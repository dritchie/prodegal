#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mkdir -p "$root/frame"
exec >>"$root/frame/check.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 pids=()
 for start in 0 1 2; do node frame-study.mjs "$start" & pids+=($!); done
 ok=yes
 for pid in "${pids[@]}"; do wait "$pid" || ok=no; done
 [[ ! -f "$root/STOP" ]] || exit 2
 if [[ $ok == yes ]] && "${PYTHON:-python3}" frame-report.py; then
  echo 'Verified lighting comparisons'
  exit 0
 fi
 echo "Incomplete, retry in $delay seconds"
 sleep "$delay"; delay=$((delay<96?delay*2:96))
done
exit 2
