#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
name=wash
target=washNew
seed=998144
if [[ ${1:-} == --even ]]; then
 name=washTone
 target=washEven
 seed=439891
 test -f "$root/wash/refs.json"
fi
mkdir -p "$root/$name" "$root/washOld" "$root/$target"
exec >>"$root/$name/render.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 if node wash-test.mjs --render "$@" && "${PYTHON:-python3}" pair-report.py "$name" washOld "$target" "$seed"; then
  echo 'Verified 64 native wash pairs'
  exit 0
 fi
 [[ ! -f "$root/STOP" ]] || exit 2
 echo "Failed, retry after $delay"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
