"""Retrospective audit of selection, using only heads trained before the ballot."""
from pathlib import Path
import json,numpy as np
from tiers import fit_tiers
d=Path('online/blind750')
web=Path('../../../../dist/graph-training/rloo/online-blind750')
rows=json.loads((web/'results.json').read_text())
h=np.load('online/blind500/refit.npz')
assert np.array_equal(h['weight'],np.load(d/'head.npz')['weight'])
rng=np.random.default_rng(750)
g=h['groups']
heads=[]
for _ in range(64):
    ix=rng.integers(len(g),size=len(g))
    heads.append(fit_tiers(h['x'],g[ix],h['targets'][ix],h['weights'][ix]))
heads=np.stack(heads).T
s=np.array([r['rollout'] for r in rows])
i,j=np.triu_indices(4,1)
out={}
for k,step in enumerate([0,750]):
    pool=np.vstack([np.load(d/f'{step}-{b}.npz')['tips'] for b in range(3)])@h['weight']
    scores=s[np.array([r['current'] for r in rows])==k]
    out[str(step)]=[len(pool),int((scores>=np.quantile(pool,.9)).sum()),int((scores<np.quantile(pool,.1)).sum()),float((pool[:,None]<scores).mean())]
print(out)
z=np.load(d/'predictions.npz')['rollout'].reshape(40,4)
assert np.allclose(s,z)
plan=json.loads((d/'plan.json').read_text())
cache={}
def feature(name):
    batch,num=name.rsplit('-',1)
    if batch not in cache:
        v=np.load(d/(batch+'.npz'))
        cache[batch]=dict(zip(v['valid'],v['tips']))
    return cache[batch][int(num)]
x=np.array([[feature(f) for f in r['files']] for r in plan])
assert np.allclose(x@h['weight'],s)
p=((x[:,i]-x[:,j])@heads>0).mean(2)
split=(p>=.25)&(p<=.75)
print('split',split.sum(),split.any(1).sum())
out['split']=split.sum(1).tolist()
for label,mask in [('split',split),('other',~split)]:
    m=np.array([r['tiers'] or [0]*4 for r in rows])
    a=m[:,j]-m[:,i]
    use=(a!=0)&mask
    hits=(s[:,i]-s[:,j])*a>0
    print(label,'strict',use.sum(),'correct',hits[use].sum(),'ties',(mask&(a==0)&(m[:,i]>0)).sum())
for key in ['review','rollout']:
 print(key,sum(r['tiers'][np.argmax(r[key])]==min(r['tiers']) for r in rows if r['tiers']))
(web/'sampling.json').write_text(json.dumps(out))
