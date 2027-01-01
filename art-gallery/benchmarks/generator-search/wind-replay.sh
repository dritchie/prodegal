#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mkdir -p "$root"/{windReplay,windOld,windNew}
exec >>"$root/windReplay/render.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 pids=()
 for i in 0 1 2 3; do node wind-replay.mjs "$i" & pids+=($!); done
 ok=yes
 for p in "${pids[@]}"; do wait "$p" || ok=no; done
 [[ ! -f "$root/STOP" ]] || exit 2
 if [[ $ok == yes ]] && "${PYTHON:-python3}" pair-report.py windReplay windOld windNew 626718; then
  echo 'Verified 64 matched keys'
  exit 0
 fi
 echo "Failed, retry after $delay"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
