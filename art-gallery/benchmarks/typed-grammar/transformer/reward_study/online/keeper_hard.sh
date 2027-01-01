set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-hard
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-hard@' -e '/^def loss(/,$d' keeper_five.py; cat keeper_hard.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-hard && cat > ../keeper-hard/driver.tmp && mv ../keeper-hard/driver.tmp ../keeper-hard/driver.py && python ../keeper-hard/driver.py >&2 && cat ../keeper-hard/results.npz" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; assert all(v.shape==(11959,) for v in dict(np.load(sys.argv[1])).values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
