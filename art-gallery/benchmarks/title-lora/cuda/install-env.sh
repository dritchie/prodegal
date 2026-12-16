#!/usr/bin/env bash
set -euo pipefail
export UV_CACHE_DIR="$HOME/prodegal/cache/uv"
export UV_PYTHON_INSTALL_DIR="$HOME/prodegal/tools/python"
export HF_HOME="$HOME/prodegal/cache/huggingface"
export TRITON_CACHE_DIR="$HOME/prodegal/cache/triton"
UV="$HOME/prodegal/tools/uv"
PY="$HOME/prodegal/envs/title-lora/bin/python"
"$UV" pip install --python "$PY" torch==2.9.1 --index-url https://download.pytorch.org/whl/cu126
"$UV" pip install --python "$PY" 'torch==2.9.1+cu126' transformers==5.27.1 peft==0.22.0 flash-linear-attention==0.5.2 safetensors
"$UV" pip freeze --python "$PY" > "$HOME/prodegal/envs/requirements-lock.txt"
"$PY" -c 'import torch,transformers,peft; print(torch.__version__,transformers.__version__,peft.__version__); print(torch.cuda.get_device_name()); x=torch.ones((32,32),device="cuda"); print((x@x).sum().item())'
