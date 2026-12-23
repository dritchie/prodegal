set -eu
cd ~/prodegal
p=runs/keeper-res.RrZg28
d=runs/keeper-floor-1250
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages:$HOME/prodegal/$p:$HOME/prodegal/runs/probe122"
export HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1
test ! -e "$d/metrics.jsonl"
echo "c7efe46217b30699669e09014f7101565f37c80e35049d91188730b2b0e36fd6  $d/head.npz" | sha256sum -c -
cp "$d/dpp_round.py" "$d/round.py"
# Pass precomputed DPP advantages directly. Preserve the pinned loss, clipping and KL monitor.
grep -Fq 'advantage=((reward-reward.mean())*n/(n-1)).cuda()' "$p/rloo.py"
sed 's/advantage=((reward-reward.mean())\*n\/(n-1)).cuda()/advantage=reward.cuda()/' "$p/rloo.py" >"$d/dpp_update.py"
grep -Fq 'advantage=reward.cuda()' "$d/dpp_update.py"
sed 's/100000+100\*target/900000+100*target/' runs/keeper-e10.v3-1000/blind_draw.py >"$d/blind_draw.py"
envs/title-lora/bin/python -u "$d/round.py" > "$d/run.log" 2>&1
test "$(wc -l < "$d/metrics.jsonl")" = 253
test -s "$d/policy-1250.pt"
envs/title-lora/bin/python -u "$d/blind_draw.py" 1250 keeper-floor-1250 > "$d/blind.log" 2>&1
touch "$d/complete"
