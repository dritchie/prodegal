"""Summarize separate pilot runs made when generation and verification were idle."""
from pathlib import Path
import json
def load(name):
    return [json.loads(line) for line in Path('cache/stage/'+name+'-rate.jsonl').read_text().splitlines()]
gpu=load('gpu')
assert [r['size'] for r in gpu]==[1,8,16,32]
ref=set(gpu[0]['solid'])
rows=[]
for r in gpu+load('js')+load('cpu'):
    assert r['n']==500
    s=set(r.pop('solid'))
    r.update(single=len(s),changed=sorted(s^ref),hours=1e6/3600/r['rate'])
    print(r)
    rows.append(r)
Path('../../../dist/graph-corpus/benchmark.json').write_text(json.dumps(rows))
