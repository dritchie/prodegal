#!/bin/bash
set -eu
cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088
export PATH="$HOME/prodegal/envs/title-lora/bin:$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3
exec 9>coverage9/supervisor.lock
flock -n 9 || exit 1
echo $$ >coverage9/supervisor.pid
exec python -u ../../../watch.py python -u grammar_continuous.py --continuous --coverage
