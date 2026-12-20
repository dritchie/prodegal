"""Evaluate frozen predictions, then refit using only fresh tier ballots through the requested step."""
from pathlib import Path
import json,numpy as np
from tiers import parse_tiers,fit_tiers
root=Path('../../../../dist/graph-training/rloo')
import sys
step=int(sys.argv[1]) if len(sys.argv)>1 else 250
assert step>=250 and step%250==0
d=Path(f'online/blind{step}')
out=root/f'online-blind{step}'
read=lambda p:json.loads(p.read_text())
rows=read(out/'results.json')
manifest=read(out/'groups.json')
export=read(Path.home()/f'Downloads/artwork-round-blind{step}-tiers-40.json')
g,y,w,k=parse_tiers(export,manifest,export['study'])
assert export['study']==f'prodegal-online-round-blind{step}-tiers-v1'
for r,v in zip(rows,export['votes'],strict=True):
    assert all(r[key]==v[key] for key in ('tiers','images','reason','keepers'))
new=np.load(d/'full_features.npz')
assert list(new['hashes'])==[h for m in manifest for h in m['detailHashes']]
old=Path('online/fresh00')
h=np.load(old/'head.npz' if step==250 else Path(f'online/blind{step-250}/refit.npz'))
assert np.array_equal(h['weight'],np.load(d/'head.npz')['weight'])
assert np.allclose(new['x']@h['weight'],np.load(d/'predictions.npz')['review'])
def metrics(m,y,w):
    loss=np.logaddexp(0,m)-y*m
    return dict(hits=int((m[y==1]>0).sum()),strict=int((y==1).sum()),ties=int((y==.5).sum()),loss=float(np.average(loss,weights=w)))
def frozen(name):
    s=np.load(d/'predictions.npz')[name]
    a,b=g.transpose(2,0,1)
    return metrics(s[a]-s[b],y,w)
rng=np.random.default_rng(250)
def summary(sub):
    counts=[];top=[];kept=[]
    for r in sub:
        if not r['tiers']:continue
        t=np.array(r['tiers']);c=np.array(r['current'])
        diff=t[~c,None]-t[c]
        counts.append([int((diff>0).sum()),int((diff==0).sum()),int((diff<0).sum())])
        top.append(int(t[c].min()<t[~c].min())-int(t[c].min()>t[~c].min()))
        kept.extend(c[r['images'].index(v['image'])] for v in r['keepers'] if v['keep'])
    a=np.array(counts);q=(a[:,0]+a[:,1]*.5)/4
    return dict(pairs=a.sum(0).tolist(),share=float(q.mean()),sets=len(a),ci=np.quantile(q[rng.integers(len(q),size=(20000,len(q)))].mean(1),[.025,.975]).tolist(),top=[top.count(i) for i in [1,0,-1]],kept=[kept.count(True),kept.count(False)])
result=dict(overall=summary(rows),styles=[summary([r for r in rows if r['style']==i]) for i in range(5)],families=[summary([r for r in rows if r['mapping']==i]) for i in range(3)],review=frozen('review'),rollout=frozen('rollout'))
print(result['overall'],result['review'],result['rollout'])
print([s['pairs'] for s in result['styles']],[s['pairs'] for s in result['families']])
prior=np.load(old/'full_features.npz')['x'] if step==250 else h['x']
X=np.vstack([prior,new['x']]).astype(float)
G=np.concatenate([h['groups'],g+len(prior)]);Y=np.vstack([h['targets'],y]);W=np.vstack([h['weights'],w])
K=np.vstack([h['keep'],k+[len(prior),0]])
weight=fit_tiers(X,G,Y,W)
a,b=G.transpose(2,0,1)
delta=X[a]-X[b]
result['train']=metrics(delta@weight,Y,W)
pred=[]
for i in range(len(G)):
    mask=np.arange(len(G))!=i
    pred.append(delta[i]@fit_tiers(X,G[mask],Y[mask],W[mask]))
result['cv']=metrics(np.stack(pred),Y,W)
print(result['train'],result['cv'])
np.savez(d/'refit.npz',weight=weight,groups=G,targets=Y,weights=W,keep=K,l2=1.,x=X)
(out/'metrics.json').write_text(json.dumps(result,allow_nan=False))
