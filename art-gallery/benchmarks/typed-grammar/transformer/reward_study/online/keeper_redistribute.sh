set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-redistribute
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-redistribute@' -e '/^def loss(/,$d' keeper_five.py; cat keeper_redistribute.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-redistribute && cat > ../keeper-redistribute/driver.tmp && mv ../keeper-redistribute/driver.tmp ../keeper-redistribute/driver.py && python ../keeper-redistribute/driver.py >&2 && cat ../keeper-redistribute/results.npz" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1])); assert a["confident"].shape==(11959,) and all(np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
