#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
exec >>"$root/parent-probe.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 if node parent_probe.mjs && [[ $(identify -ping -format '%wx%h\n' "$root/routing/parents/"*.png | grep -cx 900x900) == 24 ]]; then
  echo 'Verified 24 parent controls'
  exit 0
 fi
 [[ ! -f "$root/STOP" ]] || exit 2
 echo "Parent replay failed, retry in $delay seconds"
 sleep "$delay"; delay=$((delay<96?delay*2:96))
done
