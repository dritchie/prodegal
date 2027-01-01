#!/bin/bash
set -eu
cd "$(dirname "$0")"
version=${1:?supply version}
pages=${2:-3}
root=../../dist/atelier/runs
mkdir -p "$root"
exec >>"$root/best-study.log" 2>&1
trap 'exit 2' INT TERM
first=${3:-0}
for ((i=first; i<first+pages; i++)); do
 delay=3
 while [[ ! -f "$root/STOP" ]]; do
  date
  if bash atelier.sh "best-$version-$i" && "${PYTHON:-python3}" best-report.py "$version" "$i"; then
   echo "Verified gallery $version batch $i"
   break
  fi
  [[ ! -f "$root/STOP" ]] || exit 2
  echo "Gallery $version batch $i incomplete, retry after $delay seconds"
  sleep "$delay"; delay=$((delay<96?delay*2:96))
 done
 [[ ! -f "$root/STOP" ]] || exit 2
done
