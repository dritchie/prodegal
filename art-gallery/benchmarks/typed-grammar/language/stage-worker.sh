#!/bin/bash
# Keep the checkpoint's worker unchanged. Match its renamed kernels module.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p cache/stage
for module in graph compiler; do
  sed 's/^from kernels import /from art_kernels import /' "../renderer/$module.py" > "cache/stage/$module.py"
done
code=$(cat <<'PYTHON'
import json,pathlib,sys,shutil,tempfile
src=pathlib.Path("runs/keeper-res.RrZg28")
dest=pathlib.Path(tempfile.mkdtemp(prefix="stage-channels.",dir="runs"))
shutil.copy(src/"rl_render.py",dest)
shutil.copytree(src/"benchmarks",dest/"benchmarks",ignore=shutil.ignore_patterns("__pycache__"))
(dest/"dist").symlink_to((src/"dist").resolve())
files=json.load(sys.stdin)
for name in ["compiler.py","graph.py"]:
 (dest/"benchmarks/typed-grammar/renderer"/name).write_text(files[name])
print("runs/"+dest.name)
PYTHON
)
hex=$(printf %s "$code" | python3 -c 'import sys;print(sys.stdin.buffer.read().hex())')
python3 -c 'import pathlib,json;print(json.dumps({p.name:p.read_text() for p in pathlib.Path("cache/stage").glob("*.py")}))' |
 python3 ../../title-lora/cuda/remote.py "cd ~/prodegal; envs/title-lora/bin/python -c 'exec(bytes.fromhex(\"$hex\"))'" > cache/stage/run
cat cache/stage/run
