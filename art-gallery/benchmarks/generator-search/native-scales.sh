#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
exec >>"favorite-study/20270101/scales.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 if "${PYTHON:-python3}" native-scales.py "$@"; then echo "Verified native scales"; exit 0; fi
 [[ ! -f "$root/STOP" ]] || exit 2
 echo "Failed, retry after $delay"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
