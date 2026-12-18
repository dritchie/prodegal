from pathlib import Path
import sys,json
import numpy as np
from PIL import Image
root=Path('../../../../dist/graph-training/rloo')
from round_paths import number, runs, second, rid, d, run, out, start, end
previous=Path('online/round1')
out.mkdir(exist_ok=True)
ms=[json.loads(l) for l in (run/'metrics.jsonl').read_text().splitlines()]
assert [r['batch'] for r in ms]==list(range(start,start+len(ms)))
ref=json.loads(Path('online/round1/reference.json').read_text())
if number>=7:
    proto=np.load(next((previous/'rloo.rWm79o/styles').glob('*.npz')))
    text=proto['text'].mean(1)
    text/=np.linalg.norm(text,axis=1,keepdims=True)
for m in ms:
    if number>=7:
        sig=np.load(run/f"features-{m['batch']}.npz")['sig']
        assert len(sig)==m['rendered']
        m['styles']=np.bincount((sig@text.T).argmax(1),minlength=5).tolist()
    r=json.loads((run/f"batch-{m['batch']}.json").read_text())['rows']
    parts=[]
    for a in r:
        if 'reward' not in a:continue
        q=float(np.clip(a['quality'],-3,3))
        div=.5*float(np.clip((a['distance']-ref['dmean'])/ref['dsd'],-2,1))
        cost=-.1*np.log2(a['generatedNodes']/ref['nodes'])
        dead=-.1*a['waste']
        assert abs(q+div+cost+dead-a['reward'])<1e-5
        parts.append([q,div,cost,dead])
    totals=np.sum(parts,axis=0)/len(r)
    m.update(dict(zip(['aesthetic','diversity','size','dead'],totals)))
    m['fail']=-5*(len(r)-len(parts))/len(r)
    assert abs(sum(totals)+m['fail']-m['reward'])<1e-5
rows=[]
for i in (range(start,end+1,50) if number>=7 else [start,start+25,end-1,end] if second else [0,10,20,25]):
    if i>=start+len(ms):continue
    z=np.load(run/f'features-{i}.npz')
    imgs=[]
    for j in z['valid'][:12]:
        f=run/f'{i}-{j}.webp'
        if f.exists():
            imgs.append(f.name)
            (out/f.name).write_bytes(f.read_bytes())
    rows.append(dict(step=i,images=imgs))
(out/'metrics.tmp').write_text(json.dumps(dict(rows=rows,ms=ms)))
(out/'metrics.tmp').replace(out/'metrics.json')
print(len(ms),'batches')
for section in [ms[:5],ms[-8:-3],ms[-3:]]:
    if section:print(sum(x['rendered'] for x in section),[round(np.mean([x[k] for x in section]),5) for k in ['quality','distance','nodes','waste']])
