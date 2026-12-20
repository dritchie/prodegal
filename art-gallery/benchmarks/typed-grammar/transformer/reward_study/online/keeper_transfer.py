"""Paired test. Hold out one keeper family and add only the other challenge sets."""
from keeper_results import paths,fit_tiers
import numpy as np,json
d,out=paths(1250)
read=lambda p:json.loads(p.read_text())
h=np.load('online/fresh1500/prior.npz')
G,Y,W,X=[h[k] for k in ['groups','targets','weights','x']]
data=read(out/'results.json')
plan=read(d/'plan.json')
anchors=read(d/'anchors.json')
challenge=[i for i,r in enumerate(data['rows']) if 'keeper' in r['kinds']]
assert len(challenge)==10
which=G[:,0,0]//4
counts=[]
for i in challenge:
    r=data['rows'][i]
    a=anchors[plan[i][0]['anchor']]
    mask=~np.isin(which,[*a['excluded'],300+i])
    original=r['kinds'].index('keeper')
    x=X[1200+4*i:1204+4*i]
    assert min(np.linalg.norm(x[original]-X[4*a['trainingGroup']:4*a['trainingGroup']+4],axis=1))<1e-4
    scores=[]
    for m in (mask & ~np.isin(which,300+np.array(challenge)),mask):
        scores.append(x@fit_tiers(X,G[m],Y[m],W[m],l2=float(h['l2'])))
    scores.append(x@h['weight'])
    r['refit']=scores[-1].tolist()
    for j,k in enumerate(r['kinds']):
        if k=='high' and r['tiers'][j]>r['tiers'][original]:
            counts.append([s[original]-s[j] for s in scores])
m=np.array(counts)
data['transfer']=dict(n=len(m),hits=(m>0).sum(0).tolist(),margin=m.mean(0).tolist(),improved=int((m[:,1]>m[:,0]).sum()))
print(data['transfer'])
(out/'results.json').write_text(json.dumps(data))
