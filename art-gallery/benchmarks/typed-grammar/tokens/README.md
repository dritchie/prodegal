# Graph tokens v1

Use `~/prodegal/data/tokens-v1` on endymion. This is a lossless tokenization of
`data/quant-adaptive-v1`. The source of full precision graphs remains
`data/compact-v2`. No image or aesthetic metadata enters the sequence.

## Loading

From the token dataset directory using the existing title-lora Python environment:

```python
from reader import GraphTokens
ds = GraphTokens('.', 'train')
graph_id, ids = ds[0]
x, y = ids[:-1], ids[1:]
```

The loader returns an integer ID and a NumPy int64 array. Do not add another
BOS or EOS. PAD=0, BOS=1, EOS=2. Mask padding targets when batching. Use
length buckets and keep complete records. A context of 2,560 covers the
entire corpus, including all 62 sequences above 2,048. If packing multiple
graphs, reset positions and attention across record boundaries.

Each stem in manifest.json identifies a .bin file of concatenated little-endian
uint16 IDs and a .idx file with one little-endian uint32 triple per row. The
triple is graph ID, token offset, token count. Offsets are in tokens.
Ordering matches the quantized source, so its same-stem .jsonl.gz supplies
replay seeds by row. Verify the graph ID before using its seed list.

## Encoding and replay

Load these modules from the dataset directory using Node 22 in module mode.

```js
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tokenizer} from './tokenizer.mjs';
import {quantCodec} from './quantized.mjs';
const load = name => JSON.parse(readFileSync(name));
const t = tokenizer(load('vocab.json'));
const q = quantCodec(load('schema.json'),load('rules.json'));
const b=readFileSync('train/0000.bin'), idx=readFileSync('train/0000.idx');
const ids=new Uint16Array(b.buffer,b.byteOffset,idx.readUInt32LE(8));
const code=t.decode(ids);
const text=gunzipSync(readFileSync('../quant-adaptive-v1/train/0000.jsonl.gz')).toString();
const row=JSON.parse(text.slice(0,text.indexOf('\n')));
if(row.id!==idx.readUInt32LE(0)||row.code!==code)throw Error('Source mismatch');
const program=q.decode({code,seeds:row.seeds});
console.log(row.id,ids.length,program.version);
```

vocab.json is frozen. The 180 operation overloads use IDs 32–211. Each carries
an ordered list of variable arguments, and fixed values live in schema.json.
IDs 277–1276 cover integers 0–999. For 1,000–65,535 a high prefix (212–276)
encodes the nonzero quotient, followed by a base-1,000 remainder. This gives
one token for ordinary bins and at most two for 16-bit values. Arrays carry
a count, then primitive arguments. Seed references use 1789–1916. They index
the replay list, and contain no random seed values. IDs 1917–2047 cover
the most common symbolic arguments from the first 12 training shards.
Rare identifiers, exact literals, floating point values and oversized
references have deterministic escape encodings. In a relative stream, ID
1277 means the preceding instruction. For instruction i, ID 1277+k points
to i-1-k. Return is implicit at EOS. There are no punctuation tokens.

The stored data uses relative addressing. For a comparison only, pass
`{absolute:true}` to tokenizer as its second argument. This reinterprets ID
1277+k as instruction k, and must be used consistently for both directions.
The reference baseline learns counts by operation and argument slot on
training graphs. On validation it restricts predictions to previous lines
and uses additive smoothing of 0.5 per candidate. It measures predictability
under this simple model. It does not estimate transformer accuracy.

The decoder checks framing, arity and reference order for trusted streams.
It is not a type checker or a constrained generator. Before executing model
outputs, enforce resource limits, validate graph types, references and
project construction rules, and check actual execution.

## Reproduction

From ~/prodegal on endymion with a fresh destination or matching configuration:

```sh
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
python3 src/tokens-v1/run.py data/quant-adaptive-v1 data/tokens-v1
node src/tokens-v1/audit.mjs data/quant-adaptive-v1 data/tokens-v1
cp src/tokens-v1/reader.py src/tokens-v1/README.md data/tokens-v1/
envs/title-lora/bin/python data/tokens-v1/reader.py data/tokens-v1
```
