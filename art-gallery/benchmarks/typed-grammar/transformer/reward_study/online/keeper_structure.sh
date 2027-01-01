set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-structure
mkdir -p "$out"
python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi 'cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && OPENBLAS_NUM_THREADS=2 MKL_NUM_THREADS=2 python -' <keeper_structure.py >"$out/tmp"
python3.10 -c 'import numpy as np,sys; assert len(dict(np.load(sys.argv[1])))==2' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
