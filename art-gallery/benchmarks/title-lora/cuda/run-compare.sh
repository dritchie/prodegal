#!/usr/bin/env bash
set -euo pipefail
export HF_HOME="$HOME/prodegal/cache/huggingface"
export HF_HUB_DISABLE_XET=1
export TRITON_CACHE_DIR="$HOME/prodegal/cache/triton"
export TOKENIZERS_PARALLELISM=false
PY="$HOME/prodegal/envs/title-lora/bin/python"
SRC="$HOME/prodegal/src/title-lora"
"$PY" -u "$SRC/download_comparison.py" > "$HOME/prodegal/logs/size-comparison-download.log" 2>&1
export HF_HUB_OFFLINE=1
"$PY" "$SRC/watch_run.py" --name size-comparison-v1 -- "$PY" -u "$SRC/compare_sizes.py"
