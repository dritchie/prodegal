set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-embedding
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-embedding-low@' -e '/^def loss(/,$d' keeper_five.py; sed -n '/^di=\[\]/,/^assert len(di)/p' keeper_hard.py; echo hard_only=True; cat keeper_embedding.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-embedding-low && cat > ../keeper-embedding-low/driver.tmp && mv ../keeper-embedding-low/driver.tmp ../keeper-embedding-low/driver.py && python ../keeper-embedding-low/driver.py >&2 && cat ../keeper-embedding-low/results.npz" >"$out/lowtmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1])); assert a["preserve"].shape==(3,11959) and all(np.isfinite(v).all() for v in a.values())' "$out/lowtmp"
mv "$out/lowtmp" "$out/low.npz"
