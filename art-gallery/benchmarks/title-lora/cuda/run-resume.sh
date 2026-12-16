#!/usr/bin/env bash
set -euo pipefail
export HF_HOME="$HOME/prodegal/cache/huggingface"
export HF_HUB_OFFLINE=1
export TRITON_CACHE_DIR="$HOME/prodegal/cache/triton"
export TOKENIZERS_PARALLELISM=false
PY="$HOME/prodegal/envs/title-lora/bin/python"
SRC="$HOME/prodegal/src/title-lora"
"$PY" "$SRC/watch_run.py" --name full-lora-v2 -- "$PY" -u "$SRC/train_cuda.py" --name full-lora-v2 --epochs 3 --batch 32 --accumulation 1 --resume-from "$HOME/prodegal/runs/full-lora-v1"
"$PY" "$SRC/watch_run.py" --name full-lora-v2-evaluation -- "$PY" -u "$SRC/evaluate_cuda.py" --run full-lora-v2 --images 24
