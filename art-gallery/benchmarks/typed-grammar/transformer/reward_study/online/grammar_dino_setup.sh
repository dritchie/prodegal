set -eu
rev=f9e44c814b77203eaa57a6bdbbd535f21ede1415
mkdir -p dino/$rev
for name in config.json model.safetensors; do
 file=dino/$rev/$name
 if ! test -s "$file"; then
   curl -fsSL --retry 2 "https://huggingface.co/facebook/dinov2-base/resolve/$rev/$name" -o "$file.part"
   mv "$file.part" "$file"
 fi
done
sha256sum dino/$rev/*
