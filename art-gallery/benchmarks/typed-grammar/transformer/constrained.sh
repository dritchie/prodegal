#!/bin/bash
set -eu
cd ~/prodegal
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:/usr/local/bin:/usr/bin:/bin"
py=envs/title-lora/bin/python
name=graph15-e10-typed
extra=()
if [[ ${1:-} == structured ]]; then
  name=graph15-e10-structured
  extra=(--structured)
fi
run=runs/$name
test ! -e "$run"
python3 src/graph15/watch_run.py --name "$name" -- "$py" -u src/graph15/sample.py runs/graph15-e10 --latest --constrained "$run" "${extra[@]}"
node src/graph15/evaluate.mjs raw "$run"
PYTHONPATH=tools/quant-packages "$py" src/graph15/review.py "$run"
