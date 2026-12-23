set -eu
cd ~/prodegal
p=runs/keeper-res.RrZg28
target=${1:-1500}
case "$target" in 1500|1750) ;; *) exit 2 ;; esac
start=$((target-250))
old=runs/keeper-floor-$start
d=runs/keeper-floor-$target
test -f "$old/complete"
test -s "$old/policy-$start.pt"
mkdir "$d"
for f in head.npz scale.json center.npy dpp_reward.py dpp_update.py blind_draw.py; do
    cp "$old/$f" "$d/"
    cmp "$old/$f" "$d/$f"
done
# Use the next independent rollout seed to avoid replaying the three evaluation batches.
sed -E -e "s/^start,limit=[0-9]+,[0-9]+$/start,limit=$start,$target/" \
    -e "s#keeper-(e10[.]v3-|floor-)[0-9]+/policy-[0-9]+.pt#keeper-floor-$start/policy-$start.pt#" \
    -e "/assert state.*optimizer.*state/a\    assert state['dpp']==params" \
    -e "/^    assert state\['dpp'\]==params$/d" "$old/round.py" > "$d/round.py"
grep -Fq "start,limit=$start,$target" "$d/round.py"
grep -Fq "keeper-floor-$start/policy-$start.pt" "$d/round.py"
grep -Fq "assert state['dpp']==params" "$d/round.py"
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages:$HOME/prodegal/$p:$HOME/prodegal/runs/probe122"
export HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1
cat > "$d/train.sh" <<'TRAIN'
set -eu
target=$1
d=runs/keeper-floor-$target
envs/title-lora/bin/python -u "$d/round.py" > "$d/run.log" 2>&1
test "$(wc -l < "$d/metrics.jsonl")" = 253
test -s "$d/policy-$target.pt"
envs/title-lora/bin/python -u "$d/blind_draw.py" "$target" "keeper-floor-$target" > "$d/blind.log" 2>&1
touch "$d/complete"
TRAIN
nohup bash "$d/train.sh" "$target" </dev/null >"$d/launch.log" 2>&1 &
echo $! > "$d/pid"
sleep 5
head -4 "$d/run.log"
kill -0 "$(cat "$d/pid")"
