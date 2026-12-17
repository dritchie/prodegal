# Adaptive training data

Use `~/prodegal/data/quant-adaptive-v1/` on endymion. The reference version is
`~/prodegal/data/compact-v2/`. Both use the same graph IDs and structure splits.

## SFT

For the training target use the decoded `code` string only. Do not train on the
JSON wrapper, ID, seed, structure hash or replay list. Use complete examples and
measure length after adding prompts and end tokens. Never crop a program to fit.

```python
import gzip, json, random
from pathlib import Path

root = Path.home() / 'prodegal/data/quant-adaptive-v1'
def examples(split='train', epoch=0):
    assert split in ('train','validation','test')
    files = [f for f in json.loads((root/'manifest.json').read_text())['files']
             if f['file'].startswith(split+'/')]
    if split == 'train':
        random.Random(epoch).shuffle(files)
    for f in files:
        with gzip.open(root/f['file'], 'rt', encoding='utf-8') as stream:
            for line in stream:
                row = json.loads(line)
                yield row['id'], row['code']
```

Each gzip file is JSON Lines. Files with .verified suffixes are resume metadata.
Record IDs and sampler seeds originate in type-only-v1. Quantization can make
two distinct graphs identical as text. Reference structure assignments are
retained. Do not assume that a count of rows equals a count of unique texts.

## Compiler

Use the two .mjs modules and schema.json and rules.json from this dataset together.
From the dataset directory, the following works under Node 22 in module mode.

```js
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {quantCodec} from './quantized.mjs';
const load = path => JSON.parse(readFileSync(path));
const q = quantCodec(load('schema.json'),load('rules.json'));
const text = gunzipSync(readFileSync('train/0000.jsonl.gz')).toString();
const row = JSON.parse(text.slice(0,text.indexOf('\n')));
const art = q.decode(row);
console.log(row.id,art.version,art.seed);
```

The code uses compact-v2 operations and backward references. A seed argument
such as #0 refers to an entry in the record's seeds array. Repeated seeds
share a slot. These values are only needed for reproducing the quantized draw.
For fresh artwork, assign one random integer in [0, 2^30) to each distinct slot,
then call q.decode({code,seeds}). The seed list is independent of graph topology.
The full-precision original requires the original compact-v2 record.

For an example of generating a reproducible seed list with Node:

```js
import {createHash} from 'node:crypto';
function freshSeeds(count,globalSeed){
  return Array.from({length:count},(_,i)=>createHash('sha256')
    .update(String(globalSeed)+'/'+i).digest().readUInt32LE(0)>>>2);
}
const reroll = q.decode({code:row.code,seeds:freshSeeds(row.seeds.length,42)});
```

The trusted-data reader does not validate untrusted model output. During
generation constrain operation signatures, seed slots and references, cap
expansion cost, enforce the project's construction restrictions, validate
programs and run execution checks separately.

## Precision

The authoritative per-position domains are in rules.json. Each list is parallel
to the non-fixed keys of that instruction in schema.json. null passes the
original argument through. A range supplies min, max, log and levels. For K
levels the decoder interpolates at bin/(K-1) between the two endpoints, in log
space if requested. A leading ! preserves out-of-range values and exact zero in
signed ranges. Paired velocities use [-0.25,0.25]. Angles use bounded intervals
in their native units. Discrete controls and compatibility constants remain
exact, as do unclassified arguments, including some stored angles. No clipping
is applied. Numeric seed values never enter the training text.

The adaptive scheme gives 65,536 bins to selected simulations, fractals and
their transform controls. Log domains and selected positions, angles, thresholds
and frequencies use 1,000. Remaining quantized controls use 256. The per-position
rules take precedence over this overview. A seed slot and a reference index
are different types.

## Audit and reproduction

Run scripts from ~/prodegal with ~/prodegal/tools/node-v22.16.0-linux-x64/bin
on PATH. The sampler, lossless codec and quantizer live under src/type-only-v1,
src/compact-v2 and src/quant-v1. The matched sample uses every 19th train row,
100 per shard in train/0000 through 0009. Run render.mjs with worker indices
0 through 11 and worker count 12. measure.py expects the verified ArtCLIP
checkpoint, Pillow via PYTHONPATH=tools/quant-packages, the title-lora Python
environment and the monitored 200 W GPU setting. summarize.py aggregates raw
pixel and embedding measurements. The review exports contain compressed WebP
previews. They are separate from the measured raw RGB buffers.

token-sample.mjs regenerates the four representations of the original 5,000
training examples into runs/quant-v1/lengths. Run lengths.py with the title
Python environment. pack.py takes a worker count and verifies this calibration
sample before writing or resuming an adaptive conversion. A worker count
coprime to three distributes the training and evaluation files more evenly.
The conversion checks decoded graph validity for each record. It does not
execute all million graphs or imply that all render successfully.
