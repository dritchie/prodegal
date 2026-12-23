#!/bin/bash
set -euo pipefail
cd ~/prodegal
control=runs/keeper-continuous
exec 9>"$control/lock"
flock -n 9 || exit 1
echo $$ > "$control/pid"
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages:$HOME/prodegal/runs/keeper-res.RrZg28:$HOME/prodegal/runs/probe122"
export HF_HUB_OFFLINE=1
prev=1250
while true; do
    old=runs/keeper-e10.v3-$prev
    test ! -e "$control/STOP" || exit 0
    test ! -e "$old/STOP" || exit 0
    if ! test -f "$old/complete"; then
        if [ "$prev" = 1250 ]; then sleep 15; continue; fi
        exit 1
    fi
    test -s "$old/policy-$prev.pt"
    test "$(wc -l < "$old/metrics.jsonl")" = 253
    next=$((prev+250))
    d=runs/keeper-e10.v3-$next
    if test -e "$d/complete"; then prev=$next; continue; fi
    mkdir "$d"
    cp "$old"/{head.npz,reference.pt,cal.npy,blind_draw.py} "$d/"
    echo "52dbda573ef072693a71bd55913f3aa8de8d63c7bec06d5d3d09242af4e5a692  $d/head.npz" | sha256sum -c -
    cp "$control/round.py" "$d/"
    echo "$next" > "$control/current"
    echo "$(date) training through $next"
    envs/title-lora/bin/python -u "$d/round.py" > "$d/run.log" 2>&1
    test ! -e "$control/STOP" || exit 0
    test "$(wc -l < "$d/metrics.jsonl")" = 253
    test -s "$d/policy-$next.pt"
    touch "$d/audit-ready"
    envs/title-lora/bin/python -u "$d/blind_draw.py" "$next" "keeper-e10.v3-$next" > "$d/blind.log" 2>&1
    touch "$d/complete"
    prev=$next
done
