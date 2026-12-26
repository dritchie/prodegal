set -eu
if [ ! -f image_encoder.py ]; then curl -fsSL https://raw.githubusercontent.com/google-deepmind/tips/main/pytorch/image_encoder.py -o image_encoder.tmp; mv image_encoder.tmp image_encoder.py; fi
echo '7e8194f1c93d002cdd96c60bdb3ac71443dc669eb172478a6178992c83828c53  image_encoder.py'|sha256sum -c -
fetch(){
 if [ ! -f "$2" ]; then curl -fsSL --retry 3 "$1" -o "$2.tmp"; mv "$2.tmp" "$2"; fi
}
fetch https://storage.googleapis.com/tips_data/v1_0/checkpoints/pytorch/tips_oss_b14_highres_distilled_vision.npz tips.npz
mkdir -p sig
for f in config.json model.safetensors; do
 fetch "https://huggingface.co/google/siglip2-base-patch16-224/resolve/75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2/$f" "sig/$f"
done
uv pip install --target packages 'transformers==4.51.3' 'numpy<2.3' threadpoolctl
touch setup.done
