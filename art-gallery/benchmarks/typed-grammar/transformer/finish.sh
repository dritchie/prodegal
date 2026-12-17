#!/bin/bash
set -eu
cd ~/prodegal
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:/usr/local/bin:/usr/bin:/bin"
while [ ! -s logs/graph15-v1-exit.json ]; do sleep 10; done
python3 - <<'PY'
import json
status=json.load(open('logs/graph15-v1-exit.json'))
assert status['exit_code']==0 and not status['stop_reason']
assert json.loads(open('runs/graph15-v1/events.jsonl').read().splitlines()[-1])['complete']
PY
test ! -e runs/graph15-v1/raw
python3 src/graph15/watch_run.py --name graph15-sample-v1 -- envs/title-lora/bin/python -u src/graph15/sample.py runs/graph15-v1
node src/graph15/evaluate.mjs
PYTHONPATH=tools/quant-packages envs/title-lora/bin/python src/graph15/review.py
