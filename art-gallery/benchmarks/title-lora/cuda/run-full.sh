#!/usr/bin/env bash
set -euo pipefail
export HF_HOME="$HOME/prodegal/cache/huggingface"
export HF_HUB_OFFLINE=1
export TRITON_CACHE_DIR="$HOME/prodegal/cache/triton"
export TOKENIZERS_PARALLELISM=false
PY="$HOME/prodegal/envs/title-lora/bin/python"
"$PY" -u "$HOME/prodegal/src/title-lora/train_cuda.py" --name full-lora-v1 --epochs 3 --batch 32 --accumulation 1 > "$HOME/prodegal/logs/full-lora-v1.log" 2>&1
"$PY" -u "$HOME/prodegal/src/title-lora/evaluate_cuda.py" --run full-lora-v1 --images 24 > "$HOME/prodegal/logs/full-lora-v1-evaluation.log" 2>&1
