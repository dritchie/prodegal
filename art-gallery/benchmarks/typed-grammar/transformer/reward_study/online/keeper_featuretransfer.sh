set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-featuretransfer
mkdir -p "$out"
python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi 'cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088 && source ../../../env.sh && mkdir -p keeper-featuretransfer && cd keeper-featuretransfer && cat > driver.tmp && mv driver.tmp driver.py && OPENBLAS_NUM_THREADS=2 python driver.py' <keeper_featuretransfer.py >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1]));assert len(a)==7 and all(v.shape==(3000,) and np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
