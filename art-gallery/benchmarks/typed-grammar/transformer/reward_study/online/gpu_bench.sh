#!/bin/bash
set -eu
cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088
source ../../../env.sh
export CUDA_VISIBLE_DEVICES=0 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3
mkdir -p gpu-bench
exec 8>gpu-bench/lock
flock -n 8 || exit 1
test ! -e coverage9/STOP
test ! -e gpu-bench/STOP
kill -0 "$(cat coverage9/supervisor.pid)"
touch coverage9/STOP
resume(){
    if test ! -e gpu-bench/STOP; then
        unlink coverage9/STOP
        echo "Resuming coverage $(date)"
        exec 8>&-
        exec bash taranoke_launch.sh >>coverage9/train.log 2>&1
    fi
}
trap resume EXIT
flock -w 180 coverage9/supervisor.lock true
test -e gpu-bench/fixed.pt || ln coverage9/latest.pt gpu-bench/fixed.pt
for delay in 5 15 45; do
    test ! -e gpu-bench/STOP || exit 0
    if timeout 1200 python -u grammar_gpu_bench.py --continuous --coverage --dual-render &&
        python -c 'import json; assert all(json.load(open(f"gpu-bench/{i}.json"))["valid"]>=115 for i in range(4))'; then
        echo "Benchmark completed $(date)"
        exit 0
    fi
    echo "Benchmark failure $(date), retry in $delay"
    sleep "$delay"
done
echo "Benchmark failed, restoring trainer"
exit 1
