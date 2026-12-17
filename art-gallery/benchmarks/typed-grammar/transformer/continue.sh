#!/bin/bash
set -eu
cd ~/prodegal
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:/usr/local/bin:/usr/bin:/bin"
py=envs/title-lora/bin/python
case "${1:-2}" in
  2) prev=runs/graph15-v1; epochs=(2 3 4 5) ;;
  6) prev=runs/graph15-e5; epochs=(6 7 8 9) ;;
  10) prev=runs/graph15-e9; epochs=({10..24}) ;;
  *) exit 2 ;;
esac
for epoch in "${epochs[@]}"; do
  name=graph15-e$epoch
  run=runs/$name
  python3 src/graph15/watch_run.py --name "$name-train" -- "$py" -u src/graph15/train.py "$run" "$epoch" "$prev" --extend
  python3 src/graph15/watch_run.py --name "$name-sample" -- "$py" -u src/graph15/sample.py "$run" --latest
  node src/graph15/evaluate.mjs raw "$run"
  PYTHONPATH=tools/quant-packages "$py" src/graph15/review.py "$run"
  "$py" src/graph15/compare_epochs.py "$epoch"
  if test -f "$run/stop"; then break; fi
  prev=$run
done
