#!/bin/bash
set -eu
cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088
source ../../../env.sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3
exec 9>nearest9/supervisor.lock
flock -n 9 || exit 1
echo $$ >nearest9/supervisor.pid
exec python -u ../../../watch.py python -u grammar_continuous.py --continuous --nearest
