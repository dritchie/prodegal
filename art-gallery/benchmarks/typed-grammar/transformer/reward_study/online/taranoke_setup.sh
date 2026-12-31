#!/bin/bash
set -euo pipefail
cd ~/prodegal/benchmarks/typed-grammar/portable
source env.sh
uv pip install --python state/venv/bin/python --index-url https://download.pytorch.org/whl/cu118 torch==2.6.0
uv pip install --python state/venv/bin/python numpy==2.2.6 Pillow==11.3.0 transformers==4.51.3 scipy threadpoolctl einops
python -c 'import torch;assert torch.cuda.device_count()==2;print(torch.__version__)'
if ! test -x state/tools/node-v22.16.0-linux-x64/bin/node; then
 (cd state/tools; file=node-v22.16.0-linux-x64-glibc-217.tar.xz
 curl -fsSL --retry 3 https://unofficial-builds.nodejs.org/download/release/v22.16.0/$file -o "$file"
 echo "b9989f629d719a08fe69f7e333cc31d1be2d8388e3277968a2beae437c8d6e7b  $file" | sha256sum -c -
 mkdir -p node-v22.16.0-linux-x64
 tar xf "$file" --strip-components=1 -C node-v22.16.0-linux-x64)
fi
node -v
cd runtime/scratch/keeper12088
fetch(){
 if [ ! -s "$2" ]; then curl -fsSL --retry 3 --connect-timeout 12 --speed-time 30 --speed-limit 1024 -o "$2.tmp" "$1" && mv "$2.tmp" "$2"; fi
}
mkdir -p sig
fetch https://storage.googleapis.com/tips_data/v1_0/checkpoints/pytorch/tips_oss_b14_highres_distilled_vision.npz tips.npz
echo 'bdec4204a2f647db6336100de9ac1362d21ca2c8e1eb30d03832839f0df82423  tips.npz' | sha256sum -c -
for f in config.json model.safetensors; do
 fetch "https://huggingface.co/google/siglip2-base-patch16-224/resolve/75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2/$f" "sig/$f"
done
touch taranoke-assets.done
cd ../../..
test -f ../renderer/_growth.cpython-311-x86_64-linux-gnu.so || python ../renderer/build_growth.py
test -f ../renderer/_fused.so || NVCC=/usr/local/cuda-12.0/bin/nvcc python ../renderer/build_fused.py
touch runtime/taranoke.done
