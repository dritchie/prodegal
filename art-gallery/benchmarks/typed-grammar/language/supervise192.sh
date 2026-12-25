#!/bin/bash
# Run inside the detached session. Back off repeated crashes, never skip a shard.
set -u
cd "$HOME/prodegal/data/grammar-v2-million" || exit 1
exec 9>filter192.supervisor.lock
flock -n 9 || exit 1
delay=5
while true; do
    start=$SECONDS
    bash filter192.sh 9>&-
    rc=$?
    if [ "$rc" = 0 ] && python3 -c 'import json; d=json.load(open("filter192/status.json")); assert d["phase"]=="complete" and d["kept"]==d["total"]'; then exit 0; fi
    if ((SECONDS-start>300)); then delay=5; fi
    echo "$(date -Is) Filter exited $rc. Restarting in $delay seconds."
    sleep "$delay"
    ((delay<300)) && delay=$((delay*2>300?300:delay*2))
done
