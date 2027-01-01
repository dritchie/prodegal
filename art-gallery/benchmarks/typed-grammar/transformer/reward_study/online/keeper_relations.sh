set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-relations
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-relations@' -e '/^def loss(/,$d' keeper_five.py; cat keeper_relations.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-relations && cat > ../keeper-relations/driver.tmp && mv ../keeper-relations/driver.tmp ../keeper-relations/driver.py && python ../keeper-relations/driver.py >&2 && cat ../keeper-relations/results.npz" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1])); assert all(a[k].shape==(3,11959) for k in ("intact","shuffled")) and all(np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
