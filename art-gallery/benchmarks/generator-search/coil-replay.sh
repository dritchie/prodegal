#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
study=${1:-coil}
case "$study" in
 coil) shuffle=816901 ;;
 strand) shuffle=267754 ;;
 delta) shuffle=513007 ;;
 flight) shuffle=511003 ;;
 silk) shuffle=172465 ;;
 marsh) shuffle=251964 ;;
 sedge) shuffle=628093 ;;
 fallow) shuffle=476219 ;;
 riverbed) shuffle=824707 ;;
 cutlight) shuffle=471029 ;;
 palisade) shuffle=295957 ;;
 selvedge) shuffle=319887 ;;
 tessera) shuffle=864533 ;;
 newCoast) shuffle=276395 ;;
 harbor) shuffle=573913 ;;
 flint) shuffle=384296 ;;
 casement) shuffle=817411 ;;
 *) echo 'Unknown one-position experiment' >&2; exit 1 ;;
esac
mkdir -p "$root/$study" "$root/${study}Old" "$root/${study}New"
exec >>"$root/$study/render.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -f "$root/STOP" ]]; do
 date
 pids=()
 for i in 0 1 2; do node coil-replay.mjs "$i" "$study" & pids+=($!); done
 ok=yes
 for p in "${pids[@]}"; do wait "$p" || ok=no; done
 [[ ! -f "$root/STOP" ]] || exit 2
 if [[ $ok == yes ]] && "${PYTHON:-python3}" pair-report.py "$study" "${study}Old" "${study}New" "$shuffle"; then
  echo 'Verified 64 matched keys'
  exit 0
 fi
 echo "Failed, retry after $delay"
 sleep "$delay"
 delay=$((delay<96?delay*2:96))
done
exit 2
