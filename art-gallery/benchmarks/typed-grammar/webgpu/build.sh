#!/bin/bash
# Usage: bash build.sh /path/to/export-directory
set -eu
cd_to=$(dirname "$0")/..
src=$(cd "$cd_to" && pwd)
dst="$src/../../dist/graph-model/assets"
mkdir -p "$dst"
cp "$1"/{model.bin,model.json,tests.json,reference.bin} "$dst/"
cp "$src"/{tokens/tokenizer,compact/codec,quant/quantized,transformer/eliminate}.mjs "$dst/"
node "$src/webgpu/test.mjs"
