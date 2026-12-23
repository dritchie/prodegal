from pathlib import Path
import json,numpy as np
from dpp_reward import credit
d=Path('online/keeper_e10_live')
z=np.load(d/'dpp/dino.npz')
features=dict(zip(z['keys'],z['x'][:,1]))
g=[];old=[];nodes=[];q=[]
for i in range(1000,1003):
    rows=json.loads((d/f'audit1000/batch-{i}.json').read_text())['rows']
    valid=np.load(d/f'audit1000/features-{i}.npz')['valid']
    r=[rows[j] for j in valid]
    x=[features[f'runs/keeper-e10.v3-1000/{i}-{j}.webp'] for j in valid]
    n=[a['generatedNodes'] for a in r]
    p=[a['quality'] for a in r]
    g.extend(credit(p,x,n,1)[2])
    old.extend(a['reward']+a['penalty'] for a in r)
    nodes.extend(n);q.extend(p)
scale=np.std(old)/np.std(g)
print('sd',np.std(old),np.std(g),'scale',scale)
cost=np.maximum(0,np.log2(np.array(nodes)/32))
for weight in [.1,.125,.15]:
    score=scale*np.array(g)-weight*cost
    idx=score.argsort()[-40:]
    if weight==.1:base=idx
    print(weight,weight*cost.mean(),len(set(base)&set(idx)),np.mean(np.array(nodes)[idx]),np.mean(np.array(q)[idx]),np.mean(score))
(d/'dpp/scale.json').write_text(json.dumps(dict(scale=float(scale),weight=.125)))
