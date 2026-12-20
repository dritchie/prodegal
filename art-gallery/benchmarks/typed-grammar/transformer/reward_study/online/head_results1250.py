"""Publish aggregate metrics and per-challenge comparisons, never model weights."""
from head_comparison1250 import *
root=Path('../../../../dist/graph-training/rloo')
out=root/'headstudy1250'
out.mkdir(exist_ok=True)
cases=read(root/'online-keeper1250/results.json')['rows']
examples=[]
for g,k,j in q:
    case=cases[g-300]
    if case['tiers'][k%4]==case['tiers'][j%4]:continue
    examples.append(dict(group=g-299,keeper=case['images'][k%4],other=case['images'][j%4]))
results={}
for file in sorted(D.glob('*.json')):
    r=read(file)
    assert [a[0] for a in r['pairs']]==[v['group'] for v in examples]
    results[file.stem]=r
assert len(results)==34 and results['TIPS-0.125']['cv'][0]==868
(out/'data.json').write_text(json.dumps(dict(results=results,examples=examples),allow_nan=False))
