#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
run=$(bash stage-worker.sh)
[[ "$run" =~ ^runs/stage-channels\.[a-zA-Z0-9_-]+$ ]]
shasum -a 256 cache/request.json > cache/request.sha256
hex=$(python3 -c 'print(open("cuda.py","rb").read().hex())')
python3 ../../title-lora/cuda/remote.py "cd ~/prodegal; export PATH=\$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:\$PATH PYTHONPATH=tools/quant-packages:$run:runs/probe122; envs/title-lora/bin/python -c 'exec(bytes.fromhex(\"$hex\"))'" < cache/request.json > cache/cuda.jsonl
shasum -a 256 -c cache/request.sha256
