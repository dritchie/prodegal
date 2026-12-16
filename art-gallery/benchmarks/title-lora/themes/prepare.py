"""Add one theme target per training artwork to each original epoch."""
import hashlib, json, random
from pathlib import Path
from transformers import AutoTokenizer

root = Path.home()/'prodegal'
data = root/'data'
out = data/'theme-v1'
out.mkdir(exist_ok=True)
split = json.loads((data/'split.json').read_text())
rows = {r['number']:r['titles'] for r in json.loads((data/'titles.json').read_text())['rows']}
themes = json.loads(Path(__file__).with_name('themes.json').read_text())
assert set(map(int,themes)) == set(rows)
tok = AutoTokenizer.from_pretrained(root/'models/Qwen3.5-0.8B',local_files_only=True)
prompt = 'In one plain sentence, explain the underlying theme shared by these titles.\n'
stats = {'prompt':prompt,'source':'original tokenized epochs plus one theme per train artwork'}
for epoch in range(1,4):
    rng = random.Random(4560+epoch)
    name = f'train-epoch-{epoch}.json'
    examples = json.loads((data/'tokenized'/name).read_text())
    assert len(examples)==12800
    for n in split['splits']['train']:
        context = rng.sample(range(16),16)
        text = prompt+'\n'.join('- '+rows[n][i] for i in context)
        prefix = tok.apply_chat_template([dict(role='user',content=text)],tokenize=True,
            add_generation_prompt=True,enable_thinking=False,return_dict=False)
        answer = tok.encode(themes[str(n)],add_special_tokens=False)+[tok.eos_token_id]
        examples.append(dict(artwork=n,target_index=-1,context_indices=context,
                             offset=len(prefix),tokens=prefix+answer))
    assert {r['artwork'] for r in examples} == set(split['splits']['train'])
    length = max(len(r['tokens']) for r in examples)
    assert length <= 256,length
    path = out/name
    path.write_text(json.dumps(examples))
    stats[name] = dict(examples=len(examples),max_length=length,sha256=hashlib.sha256(path.read_bytes()).hexdigest())
(out/'manifest.json').write_text(json.dumps(stats,indent=2))
print(stats)
