"""Export named scores for the step-500 ballot and rollout viewers."""
from pathlib import Path
import json
import numpy as np
root=Path('../../../../dist/graph-training/rloo')
d=Path('online/dual500')
b=d.parent/'binary500'
read=lambda p:json.loads(p.read_text())
model=np.load(b/'frozen.npz')
labels=model['labels'].tolist()
assert labels==read(root/'binary500/data.json')['labels']
votes=read(root/'dual500/votes.json')['sets']
f=np.load(d/'full_features.npz')
assert [Path(im).name for s in votes for im in s['images']]==list(f['keys'])
x=np.hstack([f['x'],f['sig']])/np.sqrt(2)
np.testing.assert_allclose(x,np.load(d/'refit.npz')['x'][-160:],atol=1e-7)
def score(x):return x@model['weights']+model['bias']
o=np.mean([np.load(b/f'cv{i}.npz')['out'][-160:] for i in range(5)],axis=0)
held=np.c_[o[:,:8],(o[:,0]+o[:,4])/2,(o[:,1]+o[:,4])/2,(o[:,1]+o[:,2])/2]
assert held.shape==(160,len(labels)) and np.isfinite(held).all()
draws={}
for i in range(3):
    z=np.load(d/f'500-{i}.npz')
    for j,u in zip(z['valid'],score(z['tips']),strict=True):draws[f'500-{i}-{j}']=u.tolist()
assert set(draws)=={r['name'] for r in read(root/'dual500/trends/data.json')['rows']}
for i,r in enumerate(read(root/'binary500/data.json')['results']):
    assert sorted(draws,key=lambda k:-draws[k][i])[:40]==r['top']
(root/'dual500/model-scores.json').write_text(json.dumps(dict(labels=labels,held=held.tolist(),fit=score(x).tolist(),draws=draws),allow_nan=False))
