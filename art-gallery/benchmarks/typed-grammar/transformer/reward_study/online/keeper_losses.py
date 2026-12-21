"""Fixed keeper study splits. Choose L2 by corrected validation log loss."""
import numpy as np
from keeper_e10_train import d,out,read,save,metrics,solve
def sigmoid(x):
    return np.exp(-np.logaddexp(0,-x))

def focal(s,y):
    sign=2*y-1
    t=sign*s
    q=sigmoid(-t)
    ce=np.logaddexp(0,-t)
    return q*q*ce,-sign*q*q*(q+2*sigmoid(t)*ce)

def correct(s,weight):
    if weight:return s-np.log(weight)
    # At the focal-risk optimum the posterior odds equal the ratio
    # of the negative-class slope to the magnitude of the positive slope.
    return np.log(focal(s,0)[1])-np.log(-focal(s,1)[1])

def fit(x,y,mask,weight,reg):
    center=x[mask].mean(0)
    z=np.c_[x[mask]-center,np.full(mask.sum(),.1)]
    w=np.where(y[mask]==1,weight or 1,1.)
    u=solve(z,y[mask],w,np.r_[np.full(x.shape[1],reg),0],loss_grad=None if weight else focal)
    return u[:-1],u[-1]*.1-center@u[:-1]

def evaluate(y,s):
    m=metrics(y,s)
    seq=y[np.argsort(-s)]
    p=sigmoid(s)
    m.update(top5=int(seq[:round(len(y)/20)].sum()),expected=float(p.sum()),brier=float(np.mean((y-p)**2)),
             bottom=int(seq[len(y)//2:].sum()),peak=float(p.max()))
    return m

def main():
    a=np.load(d/'split.npz')
    y,fold=a['labels'],a['fold']
    train=fold!=0
    original=np.load(d/'keeper.npz')
    assert np.array_equal(a['ids'],original['ids']) and np.array_equal(fold,original['fold'])
    x=np.vstack([np.hstack([np.load(d/'features'/str(n)/f)['x'] for f in ('full_features.npz','sig.npz')]) for n in range(0,len(y),192)]).astype(float)/np.sqrt(2)
    base=d/'eval2'
    plan=read(base/'predictions.json')
    votes=read(base/'votes.json')
    assert votes['hashes']==[r['sha'] for r in plan]
    vectors={}
    for k in (0,250):
        for b in range(3):
            z=np.load(base/f'{k}-{b}.npz')
            for i,t,h in zip(z['valid'],z['tips'],z['hashes'],strict=True):
                vectors[f'{k}-{b}-{i}']=(t,str(h))
    assert all(vectors[r['name']][1]==r['digest'] for r in plan)
    bx=np.array([vectors[r['name']][0] for r in plan],float)
    by=np.isin(np.arange(len(plan)),votes['keepers']).astype(float)
    policy=np.array([r['policy'] for r in plan])
    results=[]
    cache=d/'loss-study'
    cache.mkdir(exist_ok=True)
    for weight in [1,2,4,8,16,22,0]:
        name=str(weight)+'×' if weight else 'Focal'
        cv=[]
        for reg in [.003125,.0125,.05,.2,.8,3.2]:
            s=np.zeros(len(y))
            for j in range(1,5):
                w,b=fit(x,y,train&(fold!=j),weight,reg)
                s[fold==j]=correct(x[fold==j]@w+b,weight)
            cv.append(dict(reg=reg,**evaluate(y[train],s[train])))
        best=min(cv,key=lambda r:r['loss'])
        w,b=fit(x,y,train,weight,best['reg'])
        s=correct(x@w+b,weight)
        bs=correct(bx@w+b,weight)
        if weight==1:
            np.testing.assert_allclose(s,original['scores'],atol=1e-6)
            np.testing.assert_allclose(sigmoid(bs),[r['score'] for r in plan],atol=1e-6)
        np.savez(cache/f'{weight}.npz',w=w,b=b,s=s,bs=bs)
        groups=[(y[~train],s[~train]),(by,bs)]+[(by[policy==k],bs[policy==k]) for k in (0,250)]
        tests=[evaluate(*g) for g in groups]
        results.append(dict(name=name,cv=cv,best=best,train=evaluate(y[train],s[train]),tests=tests))
        print(name,best['reg'],round(best['loss'],5),[(round(m['ap'],3),round(m['auc'],3),m['top5'],m['top'],round(m['loss'],4),round(m['expected'],1),m['bottom']) for m in tests],flush=True)
    save(out/'loss-study.json',results)

if __name__=='__main__':main()
