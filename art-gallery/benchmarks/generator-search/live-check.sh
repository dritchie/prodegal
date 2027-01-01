#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mkdir -p "$root/live"
exec >>"$root/live/check.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 if "${PYTHON:-python3}" live-check.py && node live-check.mjs && "${PYTHON:-python3}" live-check.py verify &&
    node opacity-check.mjs && [[ $(identify -ping -format '%wx%h\n' "$root/live/opacity/"*.png | grep -cx 900x900) == 2 ]]; then
  echo 'Verified native field comparisons'
  exit 0
 fi
 [[ ! -f "$root/STOP" ]] || exit 2
 echo "Field comparison failed, retry in $delay seconds"
 sleep "$delay"; delay=$((delay<96?delay*2:96))
done
exit 2
