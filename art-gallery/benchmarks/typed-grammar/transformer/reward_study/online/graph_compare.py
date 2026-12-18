"""Rolling-origin graph ablation on cumulative ballots. Run after graph_inputs.py."""
import json
from pathlib import Path
import numpy as np
def fit(x,g,l2):
    # Accelerated gradient on the same regularized BT objective as fit.py.
    a,b=g.reshape(-1,2).T
    z=x[a]-x[b]
    rate=1/(l2+.25*np.linalg.norm(z.T@z))
    rho=np.sqrt(l2*rate)
    momentum=(1-rho)/(1+rho)
    w=previous=np.zeros(x.shape[1])
    for _ in range(10000):
        grad=l2*w-z.T@(1/(1+np.exp(z@w)))
        if np.linalg.norm(grad)<1e-7:return w
        new=w-rate*grad
        w=new+momentum*(new-previous)
        previous=new
    raise ArithmeticError('BT has not converged')
d=Path('online/feedback')
x=np.load(d/'train.npy')
g=np.load(d/'head.npz')['groups']
meta=json.loads((d/'report.json').read_text())
z=np.load(d/'graph-input.npz')
valid=z['valid'].reshape(-1,4).all(1).repeat(4)
def norm(a):return a/np.linalg.norm(a,axis=1,keepdims=True)
c=z['counts'].astype(float)
reps={'Log node count':np.log1p(c.sum(1,keepdims=True)),'Operation counts':norm(c)}
for j,h in enumerate(z['x'].astype(float).transpose(1,0,2)):
    reps[f"Layer {4 if j<3 else 8} · {['mean','nodes','last'][j%3]}"]=norm(h)
for h in reps.values():h[~valid]=0
n=len(g)-sum(s['updated']['sets'] for s in meta['studies'])
splits=[]
for s in meta['studies']:
    end=n+s['updated']['sets']
    if s['step']>=775:splits.append((s,n,end))
    n=end
assert valid[g[splits[0][1]:]].all() and len(x)==len(valid)
def run(name,share,l2):
    margins=[]
    for s,n,end in splits:
        a,b=g[:n].reshape(-1,2).T
        features=x
        if share:
            h=reps[name]
            keep=valid[a]
            scale=np.linalg.norm((x[a]-x[b])[keep])/np.linalg.norm((h[a]-h[b])[keep])
            features=np.column_stack([x*np.sqrt(1-share),h*scale*np.sqrt(share)])
        scores=features@fit(features,g[:n],l2=l2)
        a,b=g[n:end].transpose(2,0,1)
        m=scores[a]-scores[b]
        if share==0 and l2==1:assert abs(np.logaddexp(0,-m).mean()-s['updated']['loss'])<1e-6
        margins.append(m)
    return np.vstack(margins)
out={}
last=meta["studies"][-1]["updated"]["sets"]
for l2 in [1.,.25]:
    for name in ['TIPS',*reps]:
        for share in ([0] if name=='TIPS' else [.1,.25,.5,1.]):
            m=run(name,share,l2)
            out[f'{name}|{share}|{l2}']=m
            print(name,l2,share,round(np.logaddexp(0,-m[:-last]).mean(),5),round(np.logaddexp(0,-m[-last:]).mean(),5),flush=True)
np.savez(d/'graph-margins.npz',**out)
