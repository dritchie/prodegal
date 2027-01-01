set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-crossfit
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-crossfit@' -e '/^def loss(/,$d' keeper_five.py; cat keeper_crossfit.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-crossfit && cat > ../keeper-crossfit/driver.tmp && mv ../keeper-crossfit/driver.tmp ../keeper-crossfit/driver.py && python ../keeper-crossfit/driver.py >&2 && cat ../keeper-crossfit/results.npz" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1])); assert a["oof"].shape==(18129,) and all(np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
