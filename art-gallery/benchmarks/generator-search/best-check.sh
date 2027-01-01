#!/bin/bash
# Check all saved graphs independently of the renderer.
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
version=${1:?supply version}
pages=${2:-3}
exec >>"$root/best-check.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 if node best-test.mjs "$version" "$pages"; then
  echo "Verified replay $version for $pages batches"
  exit 0
 fi
 [[ ! -f "$root/STOP" ]] || exit 2
 echo "Verification $version failed, retry after $delay seconds"
 sleep "$delay"; delay=$((delay<96?delay*2:96))
done
exit 2
