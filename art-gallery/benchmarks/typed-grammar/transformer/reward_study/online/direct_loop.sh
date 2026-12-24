#!/bin/bash
# Run from ~/prodegal on Endymion. Reuse the frozen Floor engine and optimizer.
set -euo pipefail
cd ~/prodegal
ctl=runs/keeper-direct-loop
src=runs/keeper-floor-2000
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages:$HOME/prodegal/runs/keeper-res.RrZg28:$HOME/prodegal/runs/probe122"
export HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1
exec 9>"$ctl/lock"
flock -n 9 || exit 1
echo $$ > "$ctl/pid"
trap 'echo "$(date) controller exited $?"' EXIT
(cd "$ctl"; sha256sum -c hashes; ../../envs/title-lora/bin/python -c 'from pathlib import Path;from floor_live_moe import verified_head;verified_head(Path("."))')
for ((prev=3620;prev<5620;prev+=250)); do
    next=$((prev+250))
    d=runs/keeper-floor-$next
    test -s "runs/keeper-floor-$prev/policy-$prev.pt"
    if test -e "$d/complete"; then continue; fi
    test ! -f "$ctl/STOP" || exit 0
    test "$(df -Pk . | awk 'END {print $4}')" -gt 5242880
    resume=()
    if [[ "$next" == 4620 && -s "$d/before-penalty-4495.pt" ]]; then
        resume=(4495)
    else
        mkdir "$d"
    fi
    cp "$src"/{center.npy,scale.json,dpp_reward.py,dpp_update.py,blind_draw.py} "$d/"
    cp "$ctl"/{head.npz,check.npz,floor_live_moe.py,failure_credit.py} "$d/"
    (cd "$d"; sha256sum -c "../keeper-direct-loop/hashes")
    # A separate sampling stream keeps the paused checkpoint's audit disjoint.
    sed -e "s/^start,limit=1750,2000$/start,limit=$prev,$next/" \
        -e "s#keeper-floor-1750/policy-1750.pt#keeper-floor-$prev/policy-$prev.pt#" \
        -e "s#if (out/'STOP').exists():break#if (out/'STOP').exists() or (out.parent/'keeper-direct-loop/STOP').exists():break#" \
        -e 's/951250+start/4951250+start/;s/91000000+/191000000+/' "$src/round.py" > "$d/round.py"
    grep -Fq "start,limit=$prev,$next" "$d/round.py"
    grep -Fq "keeper-floor-$prev/policy-$prev.pt" "$d/round.py"
    grep -Fq 'keeper-direct-loop/STOP' "$d/round.py"
    grep -Fq '4951250+start' "$d/round.py"
    envs/title-lora/bin/python "$ctl/patch_failure.py" "$d/round.py" "${resume[@]}"
    echo $$ > "$d/pid"
    echo "$next" > "$ctl/current"
    echo "$(date) training to $next"
    envs/title-lora/bin/python -u "$d/round.py" >> "$d/run.log" 2>&1
    if test -f "$ctl/STOP" || test -f "$d/STOP"; then exit 0; fi
    test "$(wc -l < "$d/metrics.jsonl")" = 253
    test -s "$d/policy-$next.pt"
    touch "$d/audit-ready" "$d/complete"
done
