set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-multirank
mkdir -p "$out"
cat keeper_rank1.py keeper_multirank.py | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi 'set -e; cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced; source ../../../../env.sh; OPENBLAS_NUM_THREADS=2 python -' >"$out/tmp"
python3.10 -c 'import numpy as np,sys; assert np.load(sys.argv[1])["d"].shape==(30088,36)' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
