"""Compare fits using the same whole-set folds as refit_feedback.py."""
import numpy as np
from fit import fit

def differences(x,g):
    a,b=g.reshape(-1,2).T
    return x[a]-x[b]

def loss(m):
    return float(np.logaddexp(0,-m).mean())

def trajectory(x,train,test=None,l2=1.):
    z=differences(x,train)
    val=differences(x,test) if test is not None else None
    points=[]
    def trace(i,w,done):
        if done or i<20 or i%5==0:
            points.append([i,loss(z@w),loss(val@w) if val is not None else 0])
    w=fit(x,train,l2=l2,trace=trace)
    return np.array(points),w

def diagnostics(x,g,weight,l2=1.):
    full,w=trajectory(x,g,l2=l2)
    assert np.allclose(weight,w)
    folds=np.array_split(np.random.default_rng(742).permutation(len(g)),5)
    runs=[]
    margins=np.empty((len(g),5))
    for f in folds:
        train=np.delete(g,f,axis=0)
        assert not np.intersect1d(train,g[f]).size
        curve,v=trajectory(x,train,g[f],l2=l2)
        margins[f]=(differences(x,g[f])@v).reshape(-1,5)
        runs.append(curve)
    cv=int((margins>0).sum())
    steps=np.unique(np.concatenate([c[:,0] for c in runs]+[full[:,0]]))
    # Once a fit converges, later points represent that same final model.
    def at(c,k):return np.interp(steps,c[:,0],c[:,k])
    train=np.average([at(c,1) for c in runs],axis=0,weights=[len(g)-len(f) for f in folds])
    valid=np.average([at(c,2) for c in runs],axis=0,weights=list(map(len,folds)))
    assert abs(valid[-1]-loss(margins))<1e-8
    curves=np.stack([steps,at(full,1),train,valid],axis=1)
    i=int(valid.argmin())
    return dict(correct=cv,steps=int(full[-1,0]),curve=curves.tolist(),best=i,
                bestByFold=[int(c[c[:,2].argmin(),0]) for c in runs],
                fullAccuracy=float(np.mean(differences(x,g)@w>0)),
                lateDrop=float(full[max(0,np.searchsorted(full[:,0],.9*full[-1,0])-1),1]-full[-1,1]))

if __name__=='__main__':
    import json
    x=np.load('online/feedback/train.npy')
    h=np.load('online/feedback/head.npz')
    a=diagnostics(x,h['groups'],h['weight'],float(h.get('l2',1.)))
    c=a.pop('curve')
    print(a,c[a['best']],c[-1],c[::max(1,len(c)//6)])
