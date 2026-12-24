# Epoch 10 language audit

Run from art-gallery/benchmarks/typed-grammar with Node 22, Python 3 with NumPy, the original dist/type-only/{1..300}.json review programs, dist/graph-tokens/vocab.json and SSH access to the frozen Endymion run. The remote commands read frozen assets and use a CUDA worker for evaluation. No optimizer runs.

```bash
set -eo pipefail
mkdir -p coverage/cache
python3 ../title-lora/cuda/remote.py 'cd ~/prodegal; tar cf - data/tokens-v1/{schema.json,config.json,rules.json,tokenizer.mjs,codec.mjs,quantized.mjs} runs/graph15-v1/ports.json runs/keeper-res.RrZg28/constraints.py src/rloo.rWm79o/{evaluate.mjs,rl_policy.py}' | tar xf - -C coverage/cache
python3 ../title-lora/cuda/remote.py 'cd ~/prodegal; envs/title-lora/bin/python -' < coverage/count.py > coverage/cache/counts.json
node coverage/collect.mjs
python3 coverage/replay.py
(cat coverage/fixtures.py | python3 -c 'import sys;print(sys.stdin.read().encode().hex())' >coverage/cache/fixture.hex); python3 ../title-lora/cuda/remote.py "cd ~/prodegal; export PATH=\$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:\$PATH PYTHONPATH=tools/quant-packages:runs/keeper-res.RrZg28:runs/probe122; envs/title-lora/bin/python -c 'exec(bytes.fromhex(\"$(cat coverage/cache/fixture.hex)\"))'" <coverage/cache/request.json >coverage/cache/gpu.jsonl
node coverage/compare.mjs
python3 coverage/report.py
```

Serve art-gallery/dist and open /graph-coverage/. The page contains written findings for this snapshot. Revisit them if changing any inputs. The report asserts frozen artifact identity and selected invariants. Counts scan every shard, while constraint replay and render checks use finite examples. Example numbers index the encoded requests from zero. The mapping list is a manual inventory. The editor inspector is evaluated at default node settings. Neither conditional controls nor all graph equivalences are exhaustively enumerated.
