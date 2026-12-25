base="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$base/state/venv/bin:$base/state/tools/node-v22.16.0-linux-x64/bin:$base/state/tools:$PATH"
export UV_CACHE_DIR="$base/state/cache"
export UV_PYTHON_INSTALL_DIR="$base/state/python"
export TRITON_CACHE_DIR="$base/state/triton"
if [ -z "${NVCC:-}" ] && [ -x /usr/local/cuda-12.6/bin/nvcc ]; then export NVCC=/usr/local/cuda-12.6/bin/nvcc; fi
