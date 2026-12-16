#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/prodegal"
export HF_HOME="$PWD/cache/huggingface" HF_HUB_OFFLINE=1 TRITON_CACHE_DIR="$PWD/cache/triton" TOKENIZERS_PARALLELISM=false
PY="$PWD/envs/title-lora/bin/python"
SRC="$PWD/src/title-lora"
D="$SRC/corpus4k"
sed -e 's@data/titles.json@src/title-lora/corpus4k/4k-titles.json@g' -e 's@data/split.json@src/title-lora/corpus4k/split.json@g' -e 's@data/tokenized@data/corpus4k@g' -e 's/== 1000/== 4000/g' -e 's/12800/60800/g' "$D/prepare_data.py" > "$D/prepare.py"
"$PY" "$D/prepare.py"
sed -e 's@data/split.json@src/title-lora/corpus4k/split.json@g' -e 's@data/tokenized@data/corpus4k@g' -e 's/12800/60800/g' -e 's/== 800/== 3800/g' "$SRC/train_cuda.py" > "$D/train.py"
"$PY" "$SRC/watch_run.py" --name corpus4k-v1 -- "$PY" -u "$D/train.py" --name corpus4k-v1 --epochs 3 --batch 32 --accumulation 1 --eval-every 400
sed -e 's/dpo/corpus4k/g' -e "s@all_titles = .*@all_titles = {t.casefold() for r in json.loads((Path(__file__).parent/'4k-titles.json').read_text())['rows'] for t in r['titles']}@" "$SRC/dpo/evaluate.py" > "$D/evaluate.py"
"$PY" "$SRC/watch_run.py" --name corpus4k-comparison-v1 -- "$PY" -u "$D/evaluate.py"
