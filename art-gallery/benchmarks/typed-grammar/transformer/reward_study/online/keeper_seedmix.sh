set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-seedmix
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-seedmix@' -e '/^def loss(/,$d' keeper_five.py; sed -e '/^part=/,$d' -e 's/def partition(n)/def partition(n,seed)/' -e 's/197+n\*10+j/17000+seed*10+j/' keeper_within.py; cat keeper_seedmix.py; sed -n '/^    assert weights.min/,$p' keeper_within.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-seedmix && cat > ../keeper-seedmix/driver.tmp && mv ../keeper-seedmix/driver.tmp ../keeper-seedmix/driver.py && python ../keeper-seedmix/driver.py >&2 && cat ../keeper-seedmix/results.npz" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1])); assert a["meanweight"].shape==(11959,) and all(np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
