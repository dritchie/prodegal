#!/bin/bash
set -eu
cd "$(dirname "$0")"
root="$PWD"
data="$root/atelier-review-data"
mkdir -p "$data"
if [ -f "$data/STOP" ]; then echo "Review is stopped"; exit 0; fi
node=$(command -v node)
python=$(command -v python3.10)
"$python" -c 'from PIL import Image'
launchctl submit -l local.prodegal.atelier-review -o "$data/service.log" -e "$data/errors.log" -- /usr/bin/env "PATH=$(dirname "$node"):$PATH" "$python" -u "$root/../typed-grammar/portable/watch.py" "$python" -u "$root/atelier_review.py"
