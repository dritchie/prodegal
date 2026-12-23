#!/bin/bash
# Run on Endymion after the 1750–2000 segment has launched.
set -euo pipefail
cd ~/prodegal
ctl=runs/keeper-floor-loop
src=runs/keeper-floor-2000
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages:$HOME/prodegal/runs/keeper-res.RrZg28:$HOME/prodegal/runs/probe122"
export HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1
make_round() {
    sed -e "s/^start,limit=1750,2000$/start,limit=$prev,$next/" \
        -e "s#keeper-floor-1750/policy-1750.pt#keeper-floor-$prev/policy-$prev.pt#" \
        -e "s#if (out/'STOP').exists():break#if (out/'STOP').exists() or (out.parent/'keeper-floor-loop/STOP').exists():break#" "$src/round.py" > "$1"
    grep -Fq "start,limit=$prev,$next" "$1"
    grep -Fq "keeper-floor-$prev/policy-$prev.pt" "$1"
    grep -Fq "keeper-floor-loop/STOP" "$1"
    grep -Fq 'verified_head(out)' "$1"
    envs/title-lora/bin/python -m py_compile "$1"
}
prev=2000
next=2250
if [[ ${1:-} == check ]]; then
    make_round "$ctl/test_round.py"
    (cd "$src"; ../../envs/title-lora/bin/python -c 'from pathlib import Path;from floor_live_moe import verified_head;verified_head(Path("."))')
    exit
fi
exec 9>"$ctl/lock"
flock -n 9 || exit 1
echo $$ > "$ctl/pid"
trap 'echo "$(date) controller exited $?"' EXIT
while :; do
    old=runs/keeper-floor-$prev
    echo "$prev" > "$ctl/current"
    echo "$(date) waiting for $prev"
    until test -f "$old/complete"; do
        if test -f "$ctl/STOP" || test -f "$old/STOP"; then exit 0; fi
        kill -0 "$(cat "$old/pid")" || exit 1
        sleep 15
    done
    test -s "$old/policy-$prev.pt"
    test "$(wc -l < "$old/metrics.jsonl")" = 253
    if test -f "$ctl/STOP" || test -f "$old/STOP"; then exit 0; fi
    next=$((prev+250))
    d=runs/keeper-floor-$next
    if test -e "$d/complete"; then prev=$next; continue; fi
    # Keep existing data intact if the filesystem runs out of working space.
    while (( $(df -Pk . | awk 'END {print $4}') < 5242880 )); do
        echo "$(date) low disk space, waiting"
        test ! -f "$ctl/STOP" || exit 0
        sleep 120
    done
    mkdir "$d"
    cp "$src"/{head.npz,center.npy,scale.json,dpp_reward.py,dpp_update.py,blind_draw.py,check.npz,floor_live_moe.py} "$d/"
    echo "0d6d71fd67d25b760e23a8917b6ba3787d24c5f0d2f78e947864dfe12b7829cb  $d/head.npz" | sha256sum -c -
    make_round "$d/round.py"
    echo $$ > "$d/pid"
    echo "$next" > "$ctl/current"
    echo "$(date) training to $next"
    envs/title-lora/bin/python -u "$d/round.py" > "$d/run.log" 2>&1
    if test -f "$ctl/STOP" || test -f "$d/STOP"; then exit 0; fi
    test "$(wc -l < "$d/metrics.jsonl")" = 253
    test -s "$d/policy-$next.pt"
    touch "$d/audit-ready"
    echo "$(date) evaluating $next"
    envs/title-lora/bin/python -u "$d/blind_draw.py" "$next" "keeper-floor-$next" > "$d/blind.log" 2>&1
    touch "$d/complete"
    prev=$next
done
