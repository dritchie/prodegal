"""Summarize frozen ballot predictions by policy."""
from keeper_losses import evaluate,sigmoid
from keeper_e10_draw import d,out,json
import numpy as np
from math import comb,hypot
root=out/'blind-floor1250-v2'
a=json.loads((root/'results.json').read_text())
z=np.load(d/'eval-floor1250/floor-scores.npz')
y=np.array([r['keep'] for r in a],float)
trained=np.array([r['policy']==1250 for r in a])
n=trained.sum()
assert len(y)==2*n
def interval(p):
    w=1.96**2/n
    return (p+w/2+np.array([-1,1])*np.sqrt(w*p*(1-p)+w*w/4))/(1+w)
p,q=y[trained].mean(),y[~trained].mean()
print('difference',p-q,p-q-hypot(p-interval(p)[0],interval(q)[1]-q),p-q+hypot(p-interval(p)[1],interval(q)[0]-q))
m=int(y.sum());n=int(n)
print('Fisher',2*sum(comb(n,k)*comb(n,m-k) for k in range(int(y[~trained].sum())+1))/comb(2*n,m))
stats=[]
for name,v in zip(z['names'],z['logits']):
    s=[evaluate(y[ix],v[ix]) for ix in (trained,~trained,np.ones(len(y),bool))]
    print(name,*np.round([s[0][k] for k in ('ap','auc','loss','expected')]+[s[1]['ap'],s[2]['ap']],3))
    stats.append(s)
(root/'models.json').write_text(json.dumps(dict(names=z['names'].tolist(),rollout=[sigmoid(v).tolist() for v in z['logits']],stats=stats)))
