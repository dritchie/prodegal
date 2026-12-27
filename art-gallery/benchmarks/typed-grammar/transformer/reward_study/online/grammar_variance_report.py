import json,numpy as np
from pathlib import Path
from dpp_reward import credit
d=Path('grammar_variance_cache')
out=Path('../../../../../dist/graph-training/rloo/keeper-e10')
s=np.load(d/'scores.npz')
a=np.load(d/'similarity.npz')
K=a['K'].astype(float)
q=s['q']
N=len(q)
def pay(i):
    r,adv,*_=credit(q[i],s['features'][i].astype(float),s['nodes'][i],scale=4.,center=a['center'])
    return np.stack([q[i],r]),np.stack([(q[i]-q[i].mean())*len(i)/(len(i)-1),adv])
def norm(i,v):
    return ((v@K[np.ix_(i,i)])*v).sum(-1)
runs=[np.load(d/f'batch{b}.npz') for b in range(16)]
batch=np.stack([r['norm'] for r in runs]).astype(float)
per=np.concatenate([r['per'] for r in runs])
for j in range(16):
    i=np.arange(16*j,16*j+16)
    raw,loo=pay(i)
    np.testing.assert_allclose(norm(i,loo),batch[j,:,1],rtol=.002)
def ratio(x):
    a=x.sum(0)
    return (a/a[:,1,None]).tolist()
result={'batch':ratio(batch),'per':ratio(per),'shuffle':{},'robust':[]}
for j in range(2):
    biggest=per[:,j,1].argmax()
    result['robust'].append(dict(index=int(biggest),share=float(per[biggest,j,1]/per[:,j,1].sum()),drop=ratio(np.delete(batch,biggest//16,0))[j]))
print(result)
for size in [16,32,64,128]:
    rng=np.random.default_rng(419)
    energy=[]
    for rep in range(128):
        parts=rng.permutation(N).reshape(-1,size)
        rs,vs=map(np.stack,zip(*(pay(i) for i in parts)))
        outer=(rs.sum((0,2))[None,:]-rs.sum(2))/(N-size)
        for i,r,v,b in zip(parts,rs,vs,outer):
            other=r-b[:,None]
            energy.append(np.stack([norm(i,t) for t in (r,v,other,.5*(other+v))],axis=-1))
    result['shuffle'][size]=ratio(np.array(energy))
m=np.load(d/'mixture.npy')
v=np.load(d/'fixed0.npz')['adv']
result['numeric']=[]
for j in range(2):
    signal,extra=(v[:,j]**2)@m[:,:2]
    result['numeric'].append([float(extra/(signal+extra)),float(extra/(extra+per[:,j,1].sum()))])
result['actions']=int(m[:,2].sum())
print(result['numeric'],result['actions'])
(out/'grammar-variance.json').write_text(json.dumps(result))
