#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mkdir -p "$root"
exec >>"$root/log" 2>&1
trap 'exit 2' INT TERM
for v in "$@"; do
 delay=3
 while [[ ! -f "$root/STOP" ]]; do
  date; echo "Rendering $v"
  pids=()
  for i in 0 1 2; do node atelier.mjs "$v" "$i" & pids+=($!); done
  ok=yes
  for p in "${pids[@]}"; do wait "$p" || ok=no; done
  [[ ! -f "$root/STOP" ]] || exit 2
  expected=64; [[ $v != 1174 ]] || expected=6; if [[ $ok == yes ]] && [[ $(identify -ping -format '%wx%h\n' "$root/$v/"*.png | grep -cx 900x900) == $expected ]]; then
   echo "Verified $v"; break
  fi
  echo "Failure $v, retry in $delay"; sleep "$delay"; delay=$((delay<96?delay*2:96))
 done
done
