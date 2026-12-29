"""Read-only replay in keeper12088. No policy updates."""
import numpy as np, json,gzip
from pathlib import Path
from dpp_reward import credit
root=Path('triple9')
scale=json.loads((root/'config.json').read_bytes())['scale']
def center(k):
    a=np.concatenate([np.load(f'kernel-replay-v1/0-{j}.npz')[k] for j in range(4)]).astype(float)
    return (a/np.linalg.norm(a,axis=1,keepdims=True)).mean(0)
centers=[np.load(next(Path('dino').glob('*/training-center.npy'))),center('early'),center('graph')]
data=[]
for step in (5250,5500,5750,6000,6250):
 for j in range(4):
    p=root/str(step)/'reuse'/f'eval{j}'
    f=np.load(p/'features.npz')
    k=np.load(p/'kernels.npz')
    q,n=f['q'],f['nodes']
    rows=json.load(gzip.open(p/'rows.gz'))
    results=[]
    for temp in (0,.25,.125,-.15,-.075):
        u=.4*np.log1p(q/.1) if temp<=0 else .4*np.log(3.5)*np.expm1(-q/temp)/np.expm1(-.25/temp)
        if temp<0:
            # Above 25%, taper the score slope as exp(-(q-.25)/tau)
            # via a soft saturation of the score before log1p.
            z=.25+temp*np.expm1(np.maximum(q-.25,0)/temp)
            u=.4*np.log1p(np.where(q>.25,z,q)/.1)
        effective=.1*np.expm1(u/.4)
        r,v=sum(w*np.stack(credit(effective,x,n,scale,center=c)[:2]) for w,x,c in zip([.5,.35,.15],[f['x'],k['early'],k['graph']],centers))
        if not temp:np.testing.assert_allclose(r,[rows[i]['reward'] for i in f['ix']],atol=1e-5)
        results.append(v)
    data.extend(np.stack([q,*results],1))
a=np.array(data)
print('count',len(a))
for l,h in [(0,.05),(.05,.15),(.15,.25),(.25,.5),(.5,.75),(.75,1.01),(.5,1.01)]:
 b=a[(a[:,0]>=l)&(a[:,0]<h),1:]
 print(l,h,len(b),b.mean(0).round(3),(np.maximum(b,0).sum(0)/np.maximum(a[:,1:],0).sum(0)).round(3),(b>0).mean(0).round(3))
