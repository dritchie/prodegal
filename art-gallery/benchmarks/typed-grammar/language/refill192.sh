#!/bin/bash
set -euo pipefail
cd "$HOME/prodegal"
run=runs/stage-channels.hxoas7vb
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$PWD/$run/benchmarks/typed-grammar/renderer:$PWD/tools/quant-packages:$PWD/$run:$PWD/runs/probe122"
cd data/grammar-v2-million
exec ../../envs/title-lora/bin/python -u refill192.py
