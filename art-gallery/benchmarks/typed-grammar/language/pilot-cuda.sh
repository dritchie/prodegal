#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
run=$(bash stage-worker.sh)
[[ "$run" =~ ^runs/stage-channels\.[a-zA-Z0-9_-]+$ ]]
hex=$(python3 -c 'print((open("acceptance.py","rb").read()+open("render-pilot.py","rb").read()).hex())')
python3 ../../title-lora/cuda/remote.py "cd ~/prodegal; export PATH=\$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:\$PATH PYTHONPATH=tools/quant-packages:$run:runs/probe122; envs/title-lora/bin/python -c 'exec(bytes.fromhex(\"$hex\"))'" < "cache/pilot/job-$1.gz" > "cache/pilot/result-$1.jsonl"
