"""Nested family CV. No test predictions used to choose stopping time or scale."""
from reg500 import X,A,B,F,Y,W,D,splits,hard,ha,hb,hdirect,hy,held,hw,base,solve
import json,numpy as np
from pathlib import Path
d=base/'early500'
web=Path('../../../../dist/graph-training/rloo/early500')
for p in [d,web]:p.mkdir(exist_ok=True,parents=True)
def paths(mask):
    x=D[mask.repeat(6)]
    y=Y[mask].ravel()
    w=W[mask].ravel()
    curve=[]
    end=solve(x,y,w,np.full(X.shape[1],.125),lambda i,u:curve.append(u))
    assert np.array_equal(end,curve[-1])
    # Full-batch AdamW: same explicit L2 objective, plus decoupled decay.
    u=np.zeros_like(end)
    m=np.zeros_like(u);v=m.copy();adam=[]
    for i in range(1,121):
        p=x@u
        grad=x.T@(w*(np.exp(-np.logaddexp(0,-p))-y))+.125*u
        m=.9*m+.1*grad
        v=.999*v+.001*grad**2
        u=u*(1-.02*.01)-.02*(m/(1-.9**i))/(np.sqrt(v/(1-.999**i))+1e-8)
        adam.append(u)
    return [np.stack([end]),np.stack(curve[1:]),np.stack(adam)]
def scale(m,y,w):
    lo,hi=0.,100.
    for _ in range(48):
        a=(lo+hi)/2
        if np.sum(w*m*(np.exp(-np.logaddexp(0,-a*m))-y))>0:hi=a
        else:lo=a
    return (lo+hi)/2
def choose(val,mask):
    y,w=Y[mask],W[mask]
    loss=((np.logaddexp(0,val)-val*y)*w).sum((1,2))/w.sum()
    best=int(loss.argmin())
    return best,scale(val[best],y,w),loss
def run(fold,rep):
    cache={}
    def get(*exclude):
        key=tuple(sorted(exclude))
        if key not in cache:
            train=~np.isin(fold,key)
            assert not set(F[train])&set(F[~train])
            cache[key]=paths(train)
        return cache[key]
    cv=np.zeros((3,*Y.shape));cal=cv.copy()
    steps=[];scales=[]
    for test in range(5):
        train=fold!=test
        steps.append([]);scales.append([])
        for j,weights in enumerate(get(test)):
            data=[(i,get(test,i)[j]) for i in range(5) if i!=test]
            n=min(len(p) for i,p in data)
            val=np.zeros((n,*Y.shape))
            for i,p in data:
                ix=fold==i
                val[:,ix]=(p[:n]@D[ix.repeat(6)].T).reshape(n,-1,6)
            best,a,_=choose(val[:,train],train)
            s=X@weights[min(best,len(weights)-1)]
            cv[j,~train]=s[A[~train]]-s[B[~train]]
            cal[j,~train]=cv[j,~train]*a
            steps[-1].append(best+1);scales[-1].append(a)
    np.testing.assert_allclose(cv[0],np.load(base/'reg500/0.125.npz')['cv'][rep],atol=1e-6)
    # Inner predictions for an all-data candidate, pooled across repeats later.
    full=[]
    for j in range(3):
        n=min(len(get(i)[j]) for i in range(5))
        val=np.zeros((n,*Y.shape))
        for i in range(5):
            ix=fold==i
            val[:,ix]=(get(i)[j][:n]@D[ix.repeat(6)].T).reshape(n,-1,6)
        full.append(val)
    np.savez(d/f'fold{rep}.npz',cv=cv,cal=cal,steps=steps,scales=scales,lb=full[1],adam=full[2])
    print(rep,steps,flush=True)
if __name__=='__main__':
    for rep,fold in enumerate(splits):
        if not (d/f'fold{rep}.npz').exists():run(fold,rep)

def report():
    folds=[np.load(d/f'fold{i}.npz') for i in range(5)]
    raw,cal=[np.stack([f[key] for f in folds],axis=1) for key in ('cv','cal')]
    steps=np.vstack([f['steps'] for f in folds])
    scales=np.vstack([f['scales'] for f in folds])
    loss=lambda m:np.logaddexp(0,m)-Y*m
    def avg(m):return float((loss(m)*W).sum((-2,-1)).mean()/W.sum())
    strict=Y==1
    ids,inv=np.unique(F,return_inverse=True)
    boot=np.random.default_rng(1209).multinomial(len(ids),np.full(len(ids),1/len(ids)),size=5000)
    def interval(delta,w):
        totals=boot@np.bincount(inv,weights=(delta.mean(0)*w).sum(1))
        counts=boot@np.bincount(inv,weights=w.sum(1))
        return np.quantile(totals[counts>0]/counts[counts>0],[.025,.975]).tolist()
    features={}
    for b in range(3):
        z=np.load(base/'dual500'/f'500-{b}.npz')
        features.update({f'500-{b}-{i}':v for i,v in zip(z['valid'],z['tips'])})
    audit=json.loads((web.parent/'dual500/trends/data.json').read_text())['rows']
    draws=np.stack([features[r['name']] for r in audit])
    results=[]
    for j,trajectory in enumerate(paths(np.ones(len(F),bool))):
        if j:
            key=['','lb','adam'][j]
            n=min([len(trajectory)]+[len(f[key]) for f in folds])
            curve=np.mean([[avg(m) for m in f[key][:n]] for f in folds],axis=0)
            best=int(curve.argmin())
        else:best=0;curve=np.array([avg(raw[0])])
        weight=trajectory[best]
        np.savez(d/(['baseline','lbfgs','adamw'][j]+'.npz'),weight=weight,step=best+1)
        pred=X@weight
        gap=pred[ha]-pred[hb]
        sel=hdirect&(hy[held]==1)
        ranks=(draws@weight).argsort()[::-1][:40]
        def acc(mask):return float((raw[j][:,mask]>0).mean()*100)
        result=dict(name=['Converged L-BFGS','Early L-BFGS','Early AdamW'][j],
            loss=avg(raw[j]),cal=avg(cal[j]),accuracy=acc(strict),hard=acc(strict&hard),other=acc(strict&~hard),
            steps=steps[:,j].tolist(),scale=float(np.median(scales[:,j])),best=best+1,curve=curve.tolist(),
            calibratedCI=interval(loss(cal[j])-loss(cal[0]),W),
            hardCI=interval((raw[j]>0).astype(float)-(raw[0]>0),strict&hard),
            reserved=int((gap[hy[held]==1]>0).sum()),direct=int((gap[sel]>0).sum()),
            active=float(np.median([audit[i]['active'] for i in ranks])),
            picks=[audit[i]['name'] for i in ranks])
        results.append(result)
        print({k:v for k,v in result.items() if k not in ('steps','curve','picks')},len(set(result['picks'])&set(results[0]['picks'])))
    (web/'data.json').write_text(json.dumps(results,allow_nan=False))
if __name__=='__main__':report()
