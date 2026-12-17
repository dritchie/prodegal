# Type-driven graph dataset

The corpus lives at `/home/dritchie/prodegal/data/type-only-v1/` on endymion.
The local gallery only needs the aggregate audit and the separate 300-image sample.
The remote source snapshot is in `~/prodegal/src/type-only-v1/`. Use its Node
runtime at `~/prodegal/tools/node-v22.16.0-linux-x64/bin/node` for replay.

## Reading records

Read the files listed in `manifest.json` after the run is complete. Each line
in a gzip shard is one JSON object. It contains an integer ID, the sampler seed,
a SHA-256 structure key and an executable, nested gallery program. The sampler
seed is distinct from seeds used by individual nodes. Use only the program as
a training target. Example Python reader for the compact JSON target:

```python
import gzip, json, pathlib, random

root = pathlib.Path.home() / 'prodegal/data/type-only-v1'

def examples(split='train', epoch=0):
    assert split in ('train', 'validation', 'test')
    manifest = json.loads((root/'manifest.json').read_text())
    files = [f for f in manifest['files'] if f['file'].startswith(split+'/')]
    if split == 'train':
        random.Random(epoch).shuffle(files)
    for f in files:
        with gzip.open(root/f['file'], 'rt', encoding='utf-8') as stream:
            for line in stream:
                row = json.loads(line)
                yield row['id'], json.dumps(row['program'], separators=(',', ':'), allow_nan=False)
```

Preserve complete graphs when packing sequences. Truncating a completion
mid-program creates an invalid target. The corpus stores original precision
so a compact graph language or parameter quantization can be evaluated later.
No model weights, images, rankings or reward labels are included.

## Construction and splits

`grammar.mjs` is shared with the review generator `open.mjs`. Expansion starts
at depth eight with 96 field and artwork requests. The process can reuse typed
expressions and repeat sources. It draws parameters over bounded domains and
uses independent scopes at blend inputs. The review seeds are outside the
training run. Render checks never select or reject training examples.

IDs start at zero. First seed is 100000000 + ID. A budget or schema rejection
advances that ID's seed by 10000000. Shards group 2000 IDs before splitting.
The first 32 bits of the hash of labeled operation structure modulo 100 give
test bucket 0, validation bucket 1 and training buckets 2–99. This keeps
numeric variants of the same skeleton together. The key includes operation,
method, input type, mode and channel labels and nested port names. It does
not distinguish shared expressions from identical copies, test semantic
equivalence or guarantee visual dissimilarity. Split sizes are approximate.

## Reproduction on endymion

Run from the remote source snapshot. Use a fresh output path for a new run.
The generation command resumes completed shards after validating their hashes.
The source and configuration must match. Manifest publication requires all
records and unique serialized program digests. The audit verifies split
isolation, record IDs, checksums and samples token lengths. The render check
executes the first training program in every fifth shard.

```sh
cd ~/prodegal/src/type-only-v1
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
out="$HOME/prodegal/data/type-only-v1"
python3 benchmarks/typed-grammar/dataset.py "$out" --workers 12
~/prodegal/envs/title-lora/bin/python benchmarks/typed-grammar/audit_dataset.py "$out" ~/prodegal/models/Qwen3.5-0.8B/tokenizer.json
node benchmarks/typed-grammar/render-check.mjs "$out"
```
