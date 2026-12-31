#!/bin/bash
set -euo pipefail
cd ~/prodegal/benchmarks/typed-grammar/portable
sed -e 's/curl -fsSL --retry 3 -o/wget -qO/' -e "s/curl -fsSL --retry 3/wget -qO-/" -e "s/ -o / -O /" -e '/exec bash setup.sh/d' bootstrap.sh >init.sh
bash init.sh
source env.sh
uv pip install --python state/venv/bin/python --index-url https://download.pytorch.org/whl/cu126 torch==2.9.1
uv pip install --python state/venv/bin/python numpy==2.2.6 Pillow==11.3.0 transformers==4.51.3 scipy threadpoolctl einops
python -c 'import torch;assert torch.cuda.is_available();print(torch.__version__)'
cd runtime/scratch/keeper12088
fetch(){
 if [ ! -s "$2" ]; then wget -nv -O "$2.tmp" "$1" && mv "$2.tmp" "$2"; fi
}
mkdir -p sig
fetch https://storage.googleapis.com/tips_data/v1_0/checkpoints/pytorch/tips_oss_b14_highres_distilled_vision.npz tips.npz
echo 'bdec4204a2f647db6336100de9ac1362d21ca2c8e1eb30d03832839f0df82423  tips.npz' | sha256sum -c -
for f in config.json model.safetensors; do
 fetch "https://huggingface.co/google/siglip2-base-patch16-224/resolve/75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2/$f" "sig/$f"
done
touch nearest-setup.done
