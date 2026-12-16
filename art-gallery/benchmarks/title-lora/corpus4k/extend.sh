#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/prodegal"
export HF_HOME="$PWD/cache/huggingface" HF_HUB_OFFLINE=1 TRITON_CACHE_DIR="$PWD/cache/triton" TOKENIZERS_PARALLELISM=false
PY="$PWD/envs/title-lora/bin/python"
SRC="$PWD/src/title-lora"
D="$SRC/corpus4k"
cmp runs/corpus4k-v1/best/adapter_model.safetensors runs/corpus4k-v1/checkpoint-003600/adapter_model.safetensors
mkdir data/corpus4k-long
cp data/corpus4k/train-epoch-*.json data/corpus4k-long/
sed -e 's@data/corpus4k@data/corpus4k-long@g' -e 's/range(a.epochs)/range(3,a.epochs)/' "$D/prepare.py" > "$D/extra.py"
"$PY" "$D/extra.py" --epochs 6
sed -e 's@data/corpus4k@data/corpus4k-long@g' -e "s/('epochs', 'batch', 'accumulation')/('batch', 'accumulation')/" -e 's/(step - warmup) \/ max(1, total_steps - warmup)/(min(step,5700) - warmup) \/ (5700 - warmup)/' -e 's/if step % a.eval_every == 0 or last:/if step % a.eval_every == 0 or step % per_epoch == 0 or last:/' "$D/train.py" > "$D/long.py"
"$PY" "$SRC/watch_run.py" --name corpus4k-long -- "$PY" -u "$D/long.py" --name corpus4k-long --resume-from "$PWD/runs/corpus4k-v1" --epochs 6 --batch 32 --accumulation 1 --eval-every 400 --patience 100
"$PY" "$SRC/watch_run.py" --name corpus4k-long-eval -- "$PY" -u "$D/compare_long.py"
