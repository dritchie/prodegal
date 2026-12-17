# Straight-line graph corpus v2

Use `~/prodegal/data/compact-v2/` on endymion. The canonical JSON archive
is `~/prodegal/data/type-only-v1/`. The earlier compact-v1 run is superseded.
Use each corpus with its own frozen schema and codec.

## Training reader

Gzip JSON Lines is only the record container. The text target is the decoded
`code` string, including real line breaks. Exclude the record ID, generation
seed, structure key and JSON escaping. Numeric arguments inside the program
are part of the target. Do not truncate a graph in the middle of an instruction.
Measure the full tokenized sequence with your prompt and EOS before packing.

```python
import gzip, json, random
from pathlib import Path

root = Path.home() / 'prodegal/data/compact-v2'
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
                yield row['id'], row['code']
```

## Reading the language

Each line assigns the next zero-based index. An instruction consists of an
operation name followed by comma-separated positional arguments in parentheses.
A reference such as `@5` reads the result on line 5. Arrays use square brackets
with semicolon-separated elements. Enum names are unquoted. The last line
returns the last assigned value. Each byte-identical expression is written
once, including equal expressions sampled independently. This sharing is
structural and does not imply identical evaluation across channel contexts.

`schema.json` specifies the ordered keys and fixed fields for every instruction.
Read variable arguments in key order skipping fixed fields. Numeric suffixes
distinguish signatures of the same operation. The schema was fitted to the first
12 training shards. The codec can express an unseen signature using the
`named_` prefix and explicit argument names. No validation or test data was
used to choose defaults. Hybrid edges reference previously defined nodes.
Their original labels are reconstructed on decode.

In the dataset directory, use Node 22 in module mode to load a trusted record:

```js
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {codec} from './codec.mjs';
const {decode,encode}=codec(JSON.parse(readFileSync('schema.json')));
const text=gunzipSync(readFileSync('train/0000.jsonl.gz')).toString();
const row=JSON.parse(text.slice(0,text.indexOf('\n')));
const program=decode(row.code);
if(encode(program)!==row.code)throw Error('Noncanonical program');
```

The codec is a serialization tool. For future model outputs, enforce resource
limits on input and expanded graphs, validate signatures, types and project
construction constraints, then test execution separately.

## Verification

The converter compared each decoded program against the exact source JSON
substring and read back each gzip file. The second pass checked ID, seed and
structure key in file order and measured every 200th training record per shard.
See `manifest.json` for hashes and `audit.json` for the token sample. Files
ending in .verified are resume markers.

To reproduce from the endymion project directory with a fresh destination:

```sh
cd ~/prodegal
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
python3 src/compact-v2/run.py data/type-only-v1 data/compact-v2 10
envs/title-lora/bin/python src/compact-v2/tokens.py data/type-only-v1 data/compact-v2
```
