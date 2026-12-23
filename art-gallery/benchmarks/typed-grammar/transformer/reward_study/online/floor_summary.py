"""Matched, disjoint Floor audit. No pending review data."""
import json,sys
from pathlib import Path
import numpy as np
import trends as t
from dpp_reward import credit
d=Path('online/keeper_e10_live')
out=Path('../../../../dist/graph-training/rloo/keeper-e10/live')
read=t.read
result={}
step=t.target
assert t.floor and step>=1250 and (step%250==0 or (step>3620 and (step-3620)%250==0) or "--paused" in sys.argv)
samples=[('Epoch 10','eval1000'),('Start','audit1000'),('Original DPP','dpp-audit1250'),('Floor 1250','floor-audit1250')]
ends=list(range(1500,min(3500,step)+1,250))+list(range(3870,step+1,250))
for end in sorted(ends+([3620] if step>=3620 else [])):samples.append((f'Floor {end}',f'floor-audit{end}'))
if step%250 and step<3620:samples.append((f'Floor {step}',f'floor-audit{step}'))
for label,folder in samples:
    path=d/folder
    if label=='Epoch 10':
        # Use a historical control, never the current ballot.
        t.draws=lambda step:path
        rows=t.pool(0)
        for r in rows:t.measure(r,path)
    else:
        rows=read(out/folder/'data.json')['rows']
        pred={}
        start=int(folder.split('audit')[-1])
        for i in range(start,start+3):
            z=np.load(path/f'features-{i}.npz')
            scores=[t.score(x) for x in z['tips']]
            pred.update({f'{i}-{j}':s for j,s in zip(z['valid'],scores)})
        for r in rows:r['score']=pred[r['name']]
        rows.sort(key=lambda r:-r['score'])
    def stats(g):
        return [len(g)]+[float(np.mean([r[k] for r in g])) for k in ('score','nn','nodes','flat','chroma','contrast','edge')]+[sum(op in r['ops'] for r in g)/len(g) for op in ('relief','map_hyperbolic','map_wallpaper','bloom','cross_relief')]
    result[label]=[stats(g) for g in (rows,rows[:40],rows[-40:])]
    print(label,np.round(result[label][0],4))
a=read(d/'dpp/matched.json')+read(d/'dpp/floor-matched.json')
assert len(a)==750
for end in ends:
    extra=read(d/f'dpp/floor{end}-matched.json')
    assert [r['step'] for r in extra]==list(range(end-250,end))
    a+=extra
blocks={}
for j,label in enumerate(['Archive','Original DPP','Floor']):
    blocks[label]=[]
    for i in range(j*250,len(a) if j==2 else (j+1)*250,50):
        b=a[i:i+50]
        row=[sum(r[k] for r in b)/sum(r['n'] for r in b) for k in ['disk','seven','hyper','wallpaper','relief','cross','flow','bloom']]+[float(np.mean([r['distance'] for r in b]))]
        blocks[label].append(row)
    print(label,np.round(blocks[label][0],4),np.round(blocks[label][-1],4))
net={}
for i in range(step,step+3):
    path=d/f'floor-audit{step}'
    z=np.load(path/f'features-{i}.npz')
    rows=read(path/f'batch-{i}.json')['rows']
    batch=[rows[k] for k in z['valid']]
    r=credit([x['quality'] for x in batch],z['dino'],[x['generatedNodes'] for x in batch],center=np.load(d/'dpp/center.npy'),**read(d/'dpp/floor.json'))[0]
    np.testing.assert_allclose(r,[x['reward'] for x in batch],atol=1e-5)
    net.update({f'{i}-{j}':float(s) for j,s in zip(z['valid'],r)})
(out/('floor-comparison.json' if step==1250 else f'floor{step}-comparison.json')).write_text(json.dumps(dict(net=net,blocks=blocks,stats=result)))
