set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-rank1
mkdir -p "$out"
run_rank1(){
python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi 'set -e; cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced; source ../../../../env.sh; OPENBLAS_NUM_THREADS=2 python -'
}
if [ "${1:-}" = means ]; then
  run_rank1 <keeper_rank1.py
else
  for name in pass scores; do
  if [ "$name" = pass ]; then flag=True; else flag=False; fi
  { cat keeper_rank1.py; echo "pass_center=$flag"; cat keeper_rank1_edit.py; } | run_rank1 >"$out/tmp"
  python3.10 -c 'import numpy as np,sys; assert np.load(sys.argv[1])["d"].shape[0]==30088' "$out/tmp"
  mv "$out/tmp" "$out/$name.npz"
  done
fi
