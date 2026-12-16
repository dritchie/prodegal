#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/prodegal"
export HF_HOME="$PWD/cache/huggingface" HF_HUB_OFFLINE=1 TRITON_CACHE_DIR="$PWD/cache/triton" TOKENIZERS_PARALLELISM=false
PY="$PWD/envs/title-lora/bin/python"
SRC="$PWD/src/title-lora"
"$PY" "$SRC/themes/prepare.py"
sed -e 's@data/tokenized@data/theme-v1@g' -e 's/12800/13600/g' "$SRC/train_cuda.py" > "$SRC/themes/train.py"
"$PY" "$SRC/watch_run.py" --name theme-v1 -- "$PY" -u "$SRC/themes/train.py" --name theme-v1 --epochs 3 --batch 32 --accumulation 1
sed -e 's/dpo/theme/g' "$SRC/dpo/evaluate.py" > "$SRC/themes/evaluate.py"
"$PY" "$SRC/watch_run.py" --name theme-comparison-v1 -- "$PY" -u "$SRC/themes/evaluate.py"
