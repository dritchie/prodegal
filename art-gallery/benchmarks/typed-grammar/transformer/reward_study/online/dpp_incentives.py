"""Recompute advantages on the trial samples with either reward, holding draws fixed."""
import numpy as np,json,torch,sys
from pathlib import Path
from dpp_reward import credit
base=Path('runs/keeper-dpp-1250')
params=json.loads((base/'scale.json').read_text())
archive=torch.load('runs/keeper-e10.v3-1000/policy-1000.pt',map_location='cpu',weights_only=True)['archive'].numpy()
stats=torch.load('runs/keeper-e10.v3-1000/reference.pt',map_location='cpu',weights_only=True)['stats']
cal=np.load('runs/keeper-e10.v3-1000/cal.npy')
for j in range(1000,1250):
    z=np.load(base/f'features-{j}.npz')
    rows=json.loads((base/f'batch-{j}.json').read_text())['rows']
    valid=[rows[i] for i in z['valid']]
    x=z['sig']
    q=np.array([x['quality'] for x in valid])
    n=np.array([x['generatedNodes'] for x in valid])
    r,adv,_,cost,_=credit(q,z['dino'],n,**params)
    np.testing.assert_allclose(r,[x['reward'] for x in valid],atol=1e-6)
    dist=1-np.partition(x@archive.T,-5,axis=1)[:,-5:].mean(1)
    bonus=.5*np.clip((dist-stats['dmean'])/stats['dsd'],-2,1)
    old=(q-cal.mean())/cal.std()+bonus-cost*.8
    old=(old-old.mean())*len(old)/(len(old)-1)
    archive=np.vstack((archive,x))[-4096:]
    print(json.dumps([j,q.tolist(),adv.tolist(),old.tolist(),cost.tolist()]))
