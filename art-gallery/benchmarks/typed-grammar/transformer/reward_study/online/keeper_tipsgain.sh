set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-tipsgain
mkdir -p "$out"
python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi 'set -e; cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced; source ../../../../env.sh; script=$(mktemp ./block-sweep.XXXXXX); trap "rm -f $script" EXIT; cat > "$script"; PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2 python "$script"' <keeper_tipsgain.py >"$out/tmp"
python3.10 -c 'import numpy as np,sys; assert np.load(sys.argv[1])["d"].shape==(30088,5)' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
