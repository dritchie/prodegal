set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-reweight
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-reweight@' -e '/^def loss(/,$d' keeper_five.py; cat keeper_reweight.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-reweight && cat > ../keeper-reweight/driver.tmp && mv ../keeper-reweight/driver.tmp ../keeper-reweight/driver.py && python ../keeper-reweight/driver.py >&2 && cat ../keeper-reweight/results.npz" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1])); assert a["hard2"].shape==(11959,) and all(np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
