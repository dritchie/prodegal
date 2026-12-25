#!/usr/bin/env bash
# Run from a fresh GPU checkout. No system installs or changes to drivers.
set -euo pipefail
cd "$(dirname "$0")"
test "$(uname -s)" = Linux
command -v node
command -v "${NVCC:-nvcc}"
command -v "${CXX:-c++}"
node -e 'if(+process.versions.node.split(".")[0]!==22)throw Error("Use Node 22")'
mkdir -p runtime
source state/venv/bin/activate
uv pip install --index-url "https://download.pytorch.org/whl/${TORCH_CUDA:-cu126}" torch==2.9.1
uv pip install numpy==2.2.6 Pillow==11.3.0
uv pip check
uv pip freeze >runtime/environment.txt
node --version >>runtime/environment.txt
"${NVCC:-nvcc}" --version >>runtime/environment.txt
python -c 'import torch; assert torch.cuda.is_available() and torch.cuda.is_bf16_supported(); print(torch.cuda.get_device_name())'
python ../renderer/build_growth.py
python ../renderer/build_fused.py
python pipeline.py check
