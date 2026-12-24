#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
run=$(cat cache/stage/run)
[[ "$run" =~ ^runs/stage-channels\.[a-zA-Z0-9_-]+$ ]]
[[ "$1" =~ ^(gpu|cpu|[1-9][0-9]?)$ && "$2" =~ ^[0-9]+$ ]]
file=throughput.py
cpuenv="export CUDA_VISIBLE_DEVICES= OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PRODEGAL_GROWTH_THREADS=1;"
if [[ $1 == gpu ]]; then cpuenv=""; fi
if [[ $1 =~ ^[0-9]+$ ]]; then file=cpu-throughput.py; fi
hex=$(python3 -c 'import sys; print(open(sys.argv[1],"rb").read().hex())' "$file")
python3 ../../title-lora/cuda/remote.py "cd ~/prodegal; $cpuenv export PATH=\$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:\$PATH PYTHONPATH=$run/benchmarks/typed-grammar/renderer:tools/quant-packages:$run:runs/probe122; envs/title-lora/bin/python -c 'exec(bytes.fromhex(\"$hex\"))' $1 $2" < cache/pilot/job-192.gz
