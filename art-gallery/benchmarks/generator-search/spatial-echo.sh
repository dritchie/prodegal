#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mkdir -p favorite-study/20270101/spatial
exec >>favorite-study/20270101/spatial/audit.log 2>&1
trap 'exit 2' INT TERM
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
for name in "$@"; do
 delay=3
 while [[ ! -f "$root/STOP" ]];do
  date
  if "${PYTHON:-python3}" spatial-echo.py "$name";then echo "Verified $name";break;fi
  [[ ! -f "$root/STOP" ]] || exit 2
  echo "Failed, retry after $delay"
  sleep "$delay"; delay=$((delay<96?delay*2:96))
 done
 [[ ! -f "$root/STOP" ]] || exit 2
done
