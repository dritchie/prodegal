#!/bin/bash
# Run on endymion from ~/prodegal. Never overwrite a previous run's logs.
set -eu
n=$1
score=$2
d=src/$n
r=runs/$n
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages"
for phase in cal "$score" "${3:-smoke}"; do
    status=logs/$n-$phase-exit.json
    until test -s "$status"; do sleep 5; done
    python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))["exit_code"] == 0' "$status"
done
test -s "$r/reference.pt"
exec python3 src/graph15/watch_run.py --name "$n-train" envs/title-lora/bin/python -u "$d/rloo.py" "$r"
