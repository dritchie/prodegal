import numpy as np
def metrics(z,t,sparse):
    seq=t[(-z).argsort()]
    rank=((z.argsort().argsort()+.5)/len(t))[t==1]
    rare=sparse[t==1]
    return dict(ap=float((seq.cumsum()/np.arange(1,len(t)+1))[seq==1].mean()),loss=float((np.logaddexp(0,z)-t*z).mean()),
        low=float(np.sort(rank)[:round(.1*len(rank))].mean()),miss=int((rank<.5).sum()),top=int((rank>=.9).sum()),
        sparse=float(rank[rare].mean()),other=float(rank[~rare].mean()),expected=float(np.exp(-np.logaddexp(0,-z)).sum()))
def intervals(mask,t,fam,s):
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
