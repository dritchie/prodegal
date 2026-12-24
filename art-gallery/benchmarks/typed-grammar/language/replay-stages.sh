#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
run=$(cat cache/stage/run)
[[ "$run" =~ ^runs/stage-channels\.[a-zA-Z0-9_-]+$ ]]
python3 prepare-replay.py
hex=$(python3 -c 'print(open("replay-stages.py","rb").read().hex())')
python3 ../../title-lora/cuda/remote.py "cd ~/prodegal; export PATH=\$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:\$PATH PYTHONPATH=tools/quant-packages:$run:runs/probe122; envs/title-lora/bin/python -c 'exec(bytes.fromhex(\"$hex\"))'" < cache/stage/replay > cache/stage/results.jsonl
