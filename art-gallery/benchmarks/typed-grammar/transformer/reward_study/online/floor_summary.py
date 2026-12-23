"""Matched, disjoint Floor audit. No pending review data."""
import json
from pathlib import Path
import numpy as np
import trends as t
from dpp_reward import credit
d=Path('online/keeper_e10_live')
out=Path('../../../../dist/graph-training/rloo/keeper-e10/live')
read=t.read
result={}
for label,folder in [('Epoch 10','eval1000'),('Start','audit1000'),('Original DPP','dpp-audit1250'),('Floor','floor-audit1250')]:
    path=d/folder
    if label=='Epoch 10':
        # Use a historical control, never the current ballot.
        t.draws=lambda step:path
        rows=t.pool(0)
        for r in rows:t.measure(r,path)
    else:
        rows=read(out/folder/'data.json')['rows']
        pred={}
        for i in range(1250 if label!='Start' else 1000,1253 if label!='Start' else 1003):
            z=np.load(path/f'features-{i}.npz')
            scores=[t.score(x) for x in z['tips']]
            pred.update({f'{i}-{j}':s for j,s in zip(z['valid'],scores)})
        for r in rows:r['score']=pred[r['name']]
        rows.sort(key=lambda r:-r['score'])
    def stats(g):
        return [len(g)]+[float(np.mean([r[k] for r in g])) for k in ('score','nn','nodes','flat','chroma','contrast','edge')]+[sum(op in r['ops'] for r in g)/len(g) for op in ('relief','map_hyperbolic','map_wallpaper','bloom')]
    result[label]=[stats(g) for g in (rows,rows[:40],rows[-40:])]
    print(label,np.round(result[label][0],4))
a=read(d/'dpp/matched.json')+read(d/'dpp/floor-matched.json')
assert len(a)==750
blocks={}
for j,label in enumerate(['Archive','Original DPP','Floor']):
    blocks[label]=[]
    for i in range(j*250,(j+1)*250,50):
        b=a[i:i+50]
        row=[sum(r[k] for r in b)/sum(r['n'] for r in b) for k in ['disk','seven','hyper','wallpaper','relief','cross','flow','bloom']]+[float(np.mean([r['distance'] for r in b]))]
        blocks[label].append(row)
    print(label,np.round(blocks[label][0],4),np.round(blocks[label][-1],4))
net={}
for i in range(1250,1253):
    path=d/'floor-audit1250'
    z=np.load(path/f'features-{i}.npz')
    rows=read(path/f'batch-{i}.json')['rows']
    batch=[rows[k] for k in z['valid']]
    r=credit([x['quality'] for x in batch],z['dino'],[x['generatedNodes'] for x in batch],center=np.load(d/'dpp/center.npy'),**read(d/'dpp/floor.json'))[0]
    np.testing.assert_allclose(r,[x['reward'] for x in batch],atol=1e-5)
    net.update({f'{i}-{j}':float(s) for j,s in zip(z['valid'],r)})
(out/'floor-comparison.json').write_text(json.dumps(dict(net=net,blocks=blocks,stats=result)))
