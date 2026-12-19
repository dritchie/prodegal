"""Leave one entire tiered comparison out at a time."""
import numpy as np
from pathlib import Path
from tiers import fit_tiers
d=Path('online/fresh00')
h=np.load(d/'head.npz')
g,y,w=[h[k] for k in ('groups','targets','weights')]
x=np.load(d/'full_features.npz')['x'].astype(float)
pred=[]
for j in range(len(g)):
    m=np.arange(len(g))!=j
    pred.append(fit_tiers(x,g[m],y[m],w[m]))
a,b=g.transpose(2,0,1)
for kind,heads in [('train',np.tile(h['weight'],(len(g),1))),('held out',np.stack(pred))]:
    margin=((x[a]-x[b])*heads[:,None,:]).sum(2)
    loss=np.logaddexp(0,margin)-y*margin
    print(kind,(margin[y==1]>0).sum(),(y==1).sum(),np.average(loss,weights=w),loss[y==1].mean())
    if kind=='held out':
        rng=np.random.default_rng(204)
        ix=rng.integers(len(g),size=(10000,len(g)))
        print(np.quantile(((margin>0)&(y==1))[ix].sum((1,2))/(y==1)[ix].sum((1,2)),[.025,.975]))
