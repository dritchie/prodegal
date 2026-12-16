#!/usr/bin/env bash
set -euo pipefail
export HF_HOME="$HOME/prodegal/cache/huggingface"
export HF_HUB_OFFLINE=1
export TRITON_CACHE_DIR="$HOME/prodegal/cache/triton"
export TOKENIZERS_PARALLELISM=false
PY="$HOME/prodegal/envs/title-lora/bin/python"
SRC="$HOME/prodegal/src/title-lora"
"$PY" "$SRC/expanded/prepare.py"
"$PY" "$SRC/watch_run.py" --name expanded-authored-v1 -- "$PY" -u "$SRC/expanded/train.py"
"$PY" "$SRC/watch_run.py" --name expanded-comparison-v1 -- "$PY" -u "$SRC/expanded/evaluate.py"
