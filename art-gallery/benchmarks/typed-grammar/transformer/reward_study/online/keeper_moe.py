"""Shadow benchmark. No change to the reward used by the policy."""
import sys
import numpy as np
from keeper_losses import d,out,read,save,evaluate,sigmoid
from keeper_e10_train import fit
from rank_solver import minimize
cache=d/'moe-v1'
config=[(k,r,g) for g in (1.,.01) for k in (2,4) for r in (0.1,1.,10.)]
seeds=(123,456,789)

def basis(x):
    # Train-only PCA via subspace iteration. Whiten the first 16 components.
    v=np.random.default_rng(502).normal(size=(x.shape[1],32))
    for _ in range(6):
        v=np.linalg.qr(x.T@(x@v))[0]
    z=x@v
    val,vec=np.linalg.eigh(z.T@z/len(x))
    return v@vec[:,-16:]/np.sqrt(val[-16:])

def parts(z,a):
    gate=z@a[0]
    p=np.exp(gate-gate.max(1,keepdims=True))
    p/=p.sum(1,keepdims=True)
    e=z@a[1]
    return p,e,(p*e).sum(1)

def objective(u,x,z,y,k,reg,gate_reg):
    w=u[:x.shape[1]]
    a=u[len(w):].reshape(2,z.shape[1],k)
    p,e,m=parts(z,a)
    s=x@w+m
    err=sigmoid(s)-y
    price=np.array([gate_reg,reg])[:,None,None]
    loss=np.sum(np.logaddexp(0,s)-y*s)+.025*(w[:-1]@w[:-1])+.5*np.sum(price*a*a)
    grad=x.T@err
    grad[:-1]+=.05*w[:-1]
    h=err[:,None]*p
    ga=np.stack([z.T@(h*(e-m[:,None])),z.T@h])+price*a
    return loss,np.r_[grad,ga.ravel()]

def train(x,z,y,w,k,reg,gate_reg,seed):
    a=np.random.default_rng(seed).normal(0,.4,(2,z.shape[1],k))
    a[1]=0
    u=minimize(lambda u:objective(u,x,z,y,k,reg,gate_reg),np.r_[w,a.ravel()],max_iter=4000)
    return u[:len(w)],u[len(w):].reshape(a.shape)

def design(x,c,v):
    return np.c_[x-c,np.full(len(x),.1)],np.c_[(x-c)@v,np.ones(len(x))]*.15

def predict(x,model):
    xx,z=design(x,model['center'],model['basis'])
    scores=[];routes=[]
    for w,a in zip(model['w'],model['a']):
        p,_,m=parts(z,a)
        scores.append(xx@w+m)
        routes.append(p)
    return np.mean(scores,axis=0),np.array(routes)

def build():
    cache.mkdir(exist_ok=True)
    a=np.load(d/'split.npz')
    y,fold=a['labels'],a['fold']
    mask=fold!=0
    orig=np.load(d/'keeper.npz')
    assert np.array_equal(a['ids'],orig['ids']) and np.array_equal(fold,orig['fold'])
    x=np.vstack([np.hstack([np.load(d/'features'/str(n)/f)['x'] for f in ('full_features.npz','sig.npz')]) for n in range(0,len(y),192)]).astype(float)/np.sqrt(2)
    train_grid(x,y,fold,a['family'],cache,orig['scores'])

def train_grid(x,y,fold,family,cache,baseline):
    mask=fold!=0
    cv=np.zeros((len(config)+1,len(y)))
    routing=np.zeros(len(cv))
    for j in [1,2,3,4,0]:
        tr=mask&(fold!=j)
        te=fold==j
        assert not set(family[tr])&set(family[te])
        c=x[tr].mean(0)
        v=basis(x[tr]-c)
        xx,z=design(x[tr],c,v)
        w,b=fit(x,y,tr,.05)
        initial=np.r_[w,10*(b+c@w)]
        cv[0,te]=x[te]@w+b
        for i,(k,r,g) in enumerate(config,1):
            if not j and i!=best:continue
            weights,experts=zip(*(train(xx,z,y[tr],initial,k,r,g,s) for s in seeds))
            model=dict(center=c,basis=v,w=np.array(weights),a=np.array(experts))
            cv[i,te],p=predict(x[te],model)
            if j:routing[i]+=p.std(axis=1).mean()/4
            print(j,k,r,round(evaluate(y[te],cv[i,te])['loss'],6),flush=True)
        if j==4:
            results=[evaluate(y[mask],s[mask]) for s in cv]
            best=min([i for i in range(1,len(results)) if routing[i]>.05],key=lambda i:results[i]['loss'])
            print('selected',config[best-1],flush=True)
    np.testing.assert_allclose(cv[0,~mask],baseline[~mask],atol=1e-6)
    np.savez(cache/'model.npz',**model)
    save(cache/'cv.json',dict(grid=config,routing=routing.tolist(),results=results,best=best))
    np.savez(cache/'holdout.npz',x=x[~mask],y=y[~mask],linear=cv[0,~mask],family=family[~mask])

def compare(y,linear,moe,routes):
    n=len(y)
    # Paired image bootstrap for the difference in per-example log losses.
    diff=np.logaddexp(0,moe)-np.logaddexp(0,linear)-y*(moe-linear)
    rng=np.random.default_rng(436)
    ci=np.percentile(diff[rng.integers(n,size=(2000,n))].mean(1),[2.5,97.5])
    return dict(linear=evaluate(y,linear),moe=evaluate(y,moe),ci=ci.tolist(),
                usage=routes.mean(1).tolist(),confidence=float(routes.max(2).mean()),
                delta=float(diff.mean()),overlap=len(set(linear.argsort()[-round(n/10):])&set(moe.argsort()[-round(n/10):])))

def benchmark(step,voted):
    if not (cache/'model.npz').exists():build()
    base=d/('eval2' if step==250 else f'eval{step}')
    plan=read(base/'predictions.json')
    vectors={}
    for k in (0,step):
        for b in range(3):
            z=np.load(base/f'{k}-{b}.npz')
            zsig=z['sig']
            for j,(i,t,h) in enumerate(zip(z['valid'],z['tips'],z['hashes'],strict=True)):
                vectors[f'{k}-{b}-{i}']=(t,str(h),zsig[j])
    assert all(vectors[r['name']][1]==r['digest'] for r in plan)
    x=np.array([vectors[r['name']][0] for r in plan],float)
    proto=np.load(next((d.parent/'round1/rloo.rWm79o/styles').glob('*.npz')))['text'].mean(1)
    proto/=np.linalg.norm(proto,axis=1,keepdims=True)
    style=(np.array([vectors[r['name']][2] for r in plan])@proto.T).argmax(1)
    policy=np.array([r['policy'] for r in plan])
    orig=np.load(d/'keeper.npz')
    linear=x@orig['weight']+orig['bias']
    np.testing.assert_allclose(sigmoid(linear),[r['score'] for r in plan],atol=1e-6)
    model=np.load(cache/'model.npz')
    s,p=predict(x,model)
    frozen=base/'moe-v1.npz'
    if not frozen.exists():np.savez(frozen,s=s,p=p,hashes=[r['sha'] for r in plan])
    data=np.load(frozen)
    assert list(data['hashes'])==[r['sha'] for r in plan]
    np.testing.assert_allclose(s,data['s'],atol=1e-7)
    if not voted:return
    votes=read(base/'votes.json')
    assert votes['hashes']==list(data['hashes'])
    y=np.isin(np.arange(len(plan)),votes['keepers']).astype(float)
    for k in (0,step):
        mask=policy==k
        save(cache/f'result-{step}-{k}.json',compare(y[mask],linear[mask],s[mask],p[:,mask]))
    save(cache/f'all-{step}.json',dict(style=style.tolist(),linear=linear.tolist(),moe=s.tolist(),y=y.tolist(),routes=p.tolist()))
    report=read(cache/'cv.json')
    a=np.load(cache/'holdout.npz')
    results={'Original holdout':compare(a['y'],a['linear'],*predict(a['x'],model))}
    for f in sorted(cache.glob('result-*.json'),key=lambda f:tuple(map(int,f.stem.split('-')[1:]))):
        _,target,k=f.stem.split('-')
        results[f'Step {target}' if k!='0' else f'Epoch 10 · round {target}']=read(f)
    allrows=[read(f) for f in sorted(cache.glob('all-*.json'))]
    results['All blind draws']=compare(*[np.concatenate([a[k] for a in allrows],axis=1 if k=='routes' else 0) for k in ('y','linear','moe','routes')])
    styles={}
    merged={k:np.concatenate([r[k] for r in allrows],axis=1 if k=='routes' else 0) for k in allrows[0]}
    for i,name in enumerate(['Sculptural','Painterly','Illustrative','Graphic','Atmospheric']):
        use=merged['style']==i
        if 0<merged['y'][use].sum()<use.sum():
            styles[name]=compare(merged['y'][use],merged['linear'][use],merged['moe'][use],merged['routes'][:,use])
    save(out/'moe.json',dict(cv=report,results=results,styles=styles))

if __name__=='__main__':
    for step in sys.argv[1:]:benchmark(int(step),True)
