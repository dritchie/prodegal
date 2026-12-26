"""Compare frozen settings on the reserved active ballot and the previous test split."""
from grammar_robust import D,y,ids,f
import json,numpy as np
d=D.parent/'grammar_active'
out=D.parents[5]/'dist/graph-training/rloo/keeper-e10'
a=np.load(d/'labels.npz')
r=np.load(d/'results.npz')
s=dict(r)
if (d/'ablate.npz').exists():s.update(np.load(d/'ablate.npz'))
target=r['target']
np.testing.assert_array_equal(target,np.r_[len(y)+np.flatnonzero(a['source']=='test'),np.flatnonzero(f==0)])
labels=np.r_[y,a['y']][target]
fam=np.r_[a['oldfam'],a['fam']][target]
names=['Original','Random','Targeted','Combined']
def metrics(z,t,sparse):
    seq=t[(-z).argsort()]
    rank=((z.argsort().argsort()+.5)/len(t))[t==1]
    rare=sparse[t==1]
    return dict(ap=float((seq.cumsum()/np.arange(1,len(t)+1))[seq==1].mean()),loss=float((np.logaddexp(0,z)-t*z).mean()),
        low=float(np.sort(rank)[:round(.1*len(rank))].mean()),miss=int((rank<.5).sum()),top=int((rank>=.9).sum()),
        sparse=float(rank[rare].mean()),other=float(rank[~rare].mean()),expected=float(np.exp(-np.logaddexp(0,-z)).sum()))
def intervals(mask,t):
    _,inverse=np.unique(fam[mask],return_inverse=True)
    n=max(inverse)+1
    rng=np.random.default_rng(531)
    def stat(z,w):
        order=(-z).argsort()
        m=w[:,order];yes=t[order]==1
        hit=m[:,yes]
        ap=(hit*hit.cumsum(1)/np.maximum(m.cumsum(1)[:,yes],1)).sum(1)/hit.sum(1)
        loss=w@(np.logaddexp(0,z)-t*z)/w.sum(1)
        return np.stack([ap,loss])
    chunks=[]
    for _ in range(30):
        w=rng.multinomial(n,np.full(n,1/n),size=100)[:,inverse].astype(float)
        chunks.append(stat(s['Combined'][mask],w)-stat(s['Original'][mask],w))
    return np.percentile(np.hstack(chunks),[2.5,97.5],axis=1).T.tolist()
res={}
fresh=target>=len(y)
for label,mask in [('Fresh',fresh),('Unseen',fresh&r['unseen']),('Previous',~fresh)]:
    t=labels[mask];rare=r['support'][mask]<=1
    result=dict(n=len(t),kept=int(t.sum()),sparse=int(t[rare].sum()),ci=intervals(mask,t),models={},images=[])
    for k in names+['random','neighbor','disagree','targeted']+[k for k in s if k.startswith(('without_','budget_'))]:
        values=[metrics(z[mask],t,rare) for z in np.atleast_2d(s[k])]
        result['models'][k]={key:float(np.mean([m[key] for m in values])) for key in values[0]}
    ranks=np.stack([(s[k][mask].argsort().argsort()+.5)/len(t) for k in names])
    for i,j in enumerate(target[mask]):
        result['images'].append(dict(id=int(np.r_[ids,a['ids']][j]),keep=bool(t[i]),rare=bool(rare[i]),rank=ranks[:,i].round(5).tolist()))
    res[label]=result
    print(label,result['n'],result['kept'],result['sparse'],result['ci'])
    for k,v in result['models'].items():
        if label=='Fresh' or k in names:print(k,*[round(n,4) for n in v.values()])
res['yield']={k:int(a['y'][a['source']==k].sum()) for k in np.unique(a['source'])}
(out/'grammar-active-results.json').write_text(json.dumps(res,allow_nan=False))
