set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-embedding
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-embedding@' -e '/^def loss(/,$d' keeper_five.py; sed -n '/^di=\[\]/,/^assert len(di)/p' keeper_hard.py; cat keeper_embedding.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-embedding && cat > ../keeper-embedding/driver.tmp && mv -n ../keeper-embedding/driver.tmp ../keeper-embedding/driver.py && python ../keeper-embedding/driver.py >&2 && cat ../keeper-embedding/results.npz" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1])); assert a["local"].shape==(3,11959) and all(np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
