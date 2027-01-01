set -eu
out=../../../../../dist/graph-training/rloo/keeper-e10/keeper-caltransfer
mkdir -p "$out"
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088 && source ../../../env.sh && mkdir -p keeper-caltransfer && cd keeper-caltransfer"
python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && cat > driver.tmp && mv driver.tmp driver.py" <keeper_caltransfer.py
python3.10 -c 'from keeper_survey import np,s,y,out;import sys; g=np.load(out.parent/"keeper-within/scores.npz")["group"]; i=slice(27088,28588);np.savez(sys.stdout.buffer,s=s[i].astype(float),g=g[i].astype("int64"),y=y[i].astype(float))' | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && python driver.py" >"$out/tmp"
python3.10 -c 'import numpy as np,sys; a=dict(np.load(sys.argv[1]));assert len(a)==4 and all(np.isfinite(v).all() for v in a.values())' "$out/tmp"
mv "$out/tmp" "$out/scores.npz"
