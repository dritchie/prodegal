"""Run on endymion from ~/prodegal with the run's training source on PYTHONPATH."""
import hashlib
import json
from pathlib import Path
import sys

import torch
from model import Model
import constraints

torch.set_num_threads(2)
root = Path(sys.argv[1])
step = int(sys.argv[2])
dest = Path(sys.argv[3])
dest.mkdir(exist_ok=True)
ck = torch.load(root/f'overnight/checkpoint-{step}.pt', map_location='cpu', weights_only=True)
cfg = ck['config']['model']
assert ck['step']==step
model = Model(**cfg).eval()
model.load_state_dict(ck['model'])
weights = {}
with (dest/'model.bin').open('wb') as f:
    for key,t in model.state_dict().items():
        assert f.tell()%256==0 and torch.isfinite(t.half()).all()
        weights[key]=f.tell()//2
        f.write(t.half().contiguous().numpy().tobytes())
def read(name):
    return json.loads(Path(name).read_text())
meta={name:read(f'data/tokens-v1/{name}.json') for name in ['schema','rules','vocab']}
meta.update(profile=read('runs/graph15-v1/ports.json')['profile'], step=step, config=cfg,
            weights=weights,sha256=hashlib.sha256((dest/'model.bin').read_bytes()).hexdigest())
(dest/'model.json').write_text(json.dumps(meta,separators=(',',':')))
vocab=meta['vocab']
constraints.setup(vocab)
traces=read(root/f'overnight/batch-{step-1}.json')['ids']
tests=[]
for ids in traces:
    g=constraints.grammar(vocab)
    m=next(g)
    digest=hashlib.sha256()
    for token in ids[1:]:
        assert m[token]
        digest.update(m.tobytes())
        m=g.send(token)
    tests.append(dict(ids=ids,sha=digest.hexdigest()))
seq=max(traces,key=len)[:1024]
positions=sorted({0,1,2,15,63,127,255,511,len(seq)-1})
with torch.no_grad():
    x=torch.tensor([seq])
    a=model(x)[0,positions]
    for p in model.parameters():p.copy_(p.half().float())
    b=model(x)[0,positions]
    with (dest/'reference.bin').open('wb') as f:
        f.write(torch.stack([a,b]).numpy().tobytes())
(dest/'tests.json').write_text(json.dumps(dict(tests=tests,seq=seq,positions=positions),separators=(',',':')))
print(cfg,positions,file=sys.stderr)
