#!/bin/bash
# Run from ~/prodegal. Keep the original job and all its checkpoints untouched.
set -eu
n=$1
deadline=$2
r=runs/$n
d=src/$n
test ! -e "$r/overnight"
test ! -e "logs/$n-night.log"
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages"
status=logs/$n-train-exit.json
echo "Waiting for the initial training job until $(date -d @$deadline)"
until test -s "$status"; do
    if (( $(date +%s) >= deadline )); then echo "Deadline elapsed"; exit 0; fi
    sleep 20
done
python3 -c 'import json,sys; r=json.load(open(sys.argv[1])); assert r["exit_code"]==0 and not r["stop_reason"],r' "$status"
test -s "$r/policy-500.pt"
test -s "$r/latest.pt"
test -s "$r/policy-300.pt"
remaining=$((deadline-$(date +%s)))
if (( remaining < 450 )); then echo "No time for evaluation"; exit 0; fi
exec python3 src/graph15/watch_run.py --name "$n-night" timeout -k 20s "$remaining" envs/title-lora/bin/python -u "$d/overnight.py" "$r" "$deadline"
