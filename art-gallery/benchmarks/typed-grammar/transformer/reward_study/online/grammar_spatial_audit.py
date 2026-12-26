import numpy as np
from grammar_robust import y,f,ids,fam,D,sigmoid
S=D.parent/'grammar_spatial'
mask=f==0
truth=y[mask]
_,families=np.unique(fam[mask],return_inverse=True)
rng=np.random.default_rng(273)
n=families.max()+1
wt=rng.multinomial(n,np.full(n,1/n),size=3000)[:,families].astype(float)
def bootstrap(s):
    s=s[mask]
    order=(-s).argsort()
    w=wt[:,order]
    pos=truth[order]==1
    loss=wt@(np.logaddexp(0,s)-truth*s)/wt.sum(1)
    hit=w[:,pos]
    ap=(hit*hit.cumsum(1)/np.maximum(w.cumsum(1)[:,pos],1)).sum(1)/hit.sum(1)
    return np.stack([loss,ap])
def intervals(scores,reference='Linear'):
    b=bootstrap(scores[reference])
    return {name:np.percentile(bootstrap(s)-b,[2.5,97.5],axis=1).T.tolist() for name,s in scores.items()}
if __name__=='__main__':
    p=np.load(S/'selected.npz')
    for kind,e in [('attention',11),('adapter',6)]:
        for seed in [132,265,398]:
            s=np.load(S/f'{kind}_16_{seed}-0.npz')['s'][e]
            labels=truth[(-s).argsort()]
            print(kind,seed,round((np.logaddexp(0,s)-truth*s).mean(),5),round((labels.cumsum()/np.arange(1,len(labels)+1))[labels==1].mean(),4))
    for i in np.where(mask&(y==1))[0][p['Linear'][mask&(y==1)].argsort()[:8]]:
        print(ids[i],[(round(100*sigmoid(p[n][i]),2),round(100*(p[n][mask]<p[n][i]).mean(),1)) for n in ['Linear','Intermediate']])
