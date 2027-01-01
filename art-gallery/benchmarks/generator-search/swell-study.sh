#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mode=${1:?mode}
case "$mode" in
 ink) study=swell; dest=swellInk; seed=138954;;
 side) study=swellBeam; dest=swellSide; seed=215633;;
 *) exit 1;;
esac
mkdir -p "$root/$study" "$root/swellOld" "$root/$dest"
exec >>"$root/$study/render.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 pids=()
 for i in 0 1 2; do node swell-test.mjs "$mode" "$i" & pids+=($!); done
 ok=yes
 for p in "${pids[@]}"; do wait "$p" || ok=no; done
 [[ ! -f "$root/STOP" ]] || exit 2
 if [[ $ok == yes ]] && node swell-test.mjs "$mode" && "${PYTHON:-python3}" pair-report.py "$study" swellOld "$dest" "$seed"; then
  echo "Verified 64 native $study comparisons"
  exit 0
 fi
 echo "Failed $study, retry after $delay"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
