#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
name=${1:?study}
one=${2:?first}
two=${3:?second}
code=${4:?shuffle seed}
mkdir -p "$root/$name"
exec >>"$root/$name/render.log" 2>&1
trap 'exit 2' INT TERM
# Archived controls are linked by pair-report directly to their original files.
draws=("$one" "$two")
case "$name" in azure|mineralInk|incision|enamel|paper|taut|slopes|beds|folds|wall|aligned|distance|levels|spacing|fiberFrame|paintSpan|reactionTime|wakes|wakeTones|plumes|carve|light|angleCut|nightArc|chromaticBeds|waveRoot|reedZonePair|hush|brook|burin) draws=("$two");; esac
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 if bash atelier.sh "${draws[@]}" && "${PYTHON:-python3}" pair-report.py "$name" "$one" "$two" "$code"; then
  echo "Verified all pairs for $name"
  exit 0
 fi
 [[ ! -f "$root/STOP" ]] || exit 2
 echo "Failure verifying $name, retrying in $delay seconds"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
