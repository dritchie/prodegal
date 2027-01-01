#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
dir=favorite-study/${1:?snapshot date}
exec >>"$dir/render.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 pids=()
 for part in 0 1 2; do node favorite-render.mjs "$1" "$part" & pids+=($!); done
 ok=yes
 for p in "${pids[@]}"; do wait "$p" || ok=no; done
 [[ ! -f "$root/STOP" ]] || exit 2
 if [[ $ok == yes ]] && [[ $(identify -ping -format '%wx%h\n' "$dir/"???.png | grep -cx 900x900) == $(node -p "require('./$dir/index.json').length") ]] && montage "$dir/"???.png -tile 6x6 -geometry 180x180+2+2 -background '#161615' "$dir/panel-%d.jpg"; then
  echo "Verified favorite references"
  exit 0
 fi
 echo "Failed, retry after $delay"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
