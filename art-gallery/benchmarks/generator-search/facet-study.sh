#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
mkdir -p "$root/facets"
exec >>"$root/facets/check.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 if bash atelier.sh facetPlain facetBody facetLight && "${PYTHON:-python3}" facet-report.py &&
    "${PYTHON:-python3}" hue_counts.py facetPlain facetBody facetLight; then
  echo 'Matched comparison ready'
  exit 0
 fi
 [[ ! -f "$root/STOP" ]] || exit 2
 echo "Incomplete comparison, retry in $delay seconds"
 sleep "$delay"; delay=$((delay<96?delay*2:96))
done
exit 2
