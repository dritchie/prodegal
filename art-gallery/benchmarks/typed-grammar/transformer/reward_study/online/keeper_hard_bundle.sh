set -eu
# Preserve training-only feature means used to score new inputs.
{ sed -e 's@../keeper-five@../keeper-hard@' -e '/^cfg=/,$d' keeper_five.py
  sed -n '/^ix=train/,/^D=normalized/p' keeper_hard.py
  cat <<'PY'
dump(run/'target.npz',x_mean=T(x)[ix].mean(0).cpu().numpy(),dino_mean=di[ix].mean(0).cpu().numpy(),
     ids=ix,dino_hash=hashlib.sha256(di.cpu().numpy().tobytes()).hexdigest())
PY
} | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi 'cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && OPENBLAS_NUM_THREADS=2 python -'
