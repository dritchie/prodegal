#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=../../dist/atelier/runs
exec >>"$root/fallow/peers.log" 2>&1
trap 'exit 2' INT TERM
delay=3
while [[ ! -e "$root/STOP" ]];do
 date
 jobs=()
 for i in 0 1 2;do node fallow-peers.mjs "$i" & jobs+=($!);done
 success=yes
 for pid in "${jobs[@]}";do wait "$pid" || success=no;done
 [[ ! -e "$root/STOP" ]] || exit 2
 if [[ $success == yes && $(find "$root"/fallowPeers[012] -name '??.png'|wc -l) -eq 192 ]];then
  echo '192 unchanged Fibers drawings reconstructed'
  exit 0
 fi
 echo "Verification failed, retry in $delay"
 sleep "$delay";delay=$((delay<96?delay*2:96))
done
exit 2
