"""Run on stdin in balanced/ with the pinned portable environment. No fitting."""
import sys
import numpy as np
from pathlib import Path

folders=list(map(Path,['grammar_bench','grammar_active','grammar_active2','grammar_active3']))
labs=[np.load(f/('labels.npz' if i else 'split.npz')) for i,f in enumerate(folders)]
rows=[]
for f,l in zip(folders,labs):
    ids=l['ids']
    for i in range(0,len(ids),256):
        with np.load(f/f'{i//256:03}.npz') as a:
            np.testing.assert_array_equal(a['ids'],ids[i:i+256])
            rows.append(a['x'])
for j in range(2):
    for i in range(0,1500,12):
        rows.append(np.load(f'blind-{j}-{i}.npz')['x'])
x=np.concatenate(rows)
del rows
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
y=np.concatenate([l['y'] for l in labs])[tr]
center=np.load('grammar_active3/combo_moe10-0.npz')['center']
w=np.load('fits/linear-False-0.npy').astype('f')
s=x@w[:-1]-center@w[:-1]+.1*w[-1]
np.testing.assert_allclose(s[-3000:],np.load('blind-results.npz')['linear-False'],atol=.0002)
a=np.load('fits/linear-False.npz')
np.testing.assert_allclose(s[a['te']],a['s'],atol=.0002)
out=dict(s=s)
for j in range(2):
    sl=slice(j*768,(j+1)*768)
    v=x[:,sl].copy()
    np.testing.assert_allclose(np.linalg.norm(v,axis=1),1/np.sqrt(10),atol=.00002)
    h=w[sl]
    # Derivative of normalized channel scaling, including the denominator.
    t=v[tr]
    grad=t*h-10*t*t*(t@h)[:,None]
    def mean(mask):return grad[mask].mean(0)
    hard=mean((y==1)&(s[tr]<0))
    easy=mean((y==1)&(s[tr]>=0))
    neg=mean(y==0)
    for name,d in [('redistribute',hard-easy),('separate',hard-neg),
                   ('suppress',-np.sqrt((t*t).mean(0))),('flatten',-abs(h))]:
        d=np.clip(d/d.std(),-3,3)
        for k,b in enumerate([-.25,.125,.25,.5,1.]):
            gain=np.exp(d*b)
            u=v*gain
            key=f'{j}_{name}_{k}'
            out[key]=(u@h)/(np.sqrt(10)*np.linalg.norm(u,axis=1))-v@h
            out['gain_'+key]=gain
np.savez(sys.stdout.buffer,**out)
