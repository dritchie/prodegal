"""From reward_study: OPENBLAS_NUM_THREADS=1 python3.10 online/grammar_fit.py
Models are selected using only out-of-fold log loss on the new training rows.
The permanent historical holdout is never used for fitting.
"""
from pathlib import Path
import json,time,sys,os
import numpy as np
import keeper_losses as losses
import keeper_moe as moe
from grammar_history import history,archived
from concurrent.futures import ProcessPoolExecutor,as_completed
D=Path('online/grammar_bench')
regs=[.003125,.0125,.05,.2,.8,3.2]
def store(path,**kw):
    tmp=path.with_suffix(f'.{os.getpid()}.partial.npz')
    np.savez(tmp,**kw)
    tmp.replace(path)
def inputs():
    data=np.load(D/'split.npz')
    y,fold=data['y'],data['fold']
    if not (D/'x.npy').exists():
        parts=[]
        for j in range(48):
            with np.load(D/f'{j:03}.npz') as a:
                np.testing.assert_array_equal(a['ids'],data['ids'][j*256:j*256+256])
                parts.append(np.hstack([a['tips'],a['sig']]))
        x=np.vstack(parts).astype(float)/np.sqrt(2)
        assert np.allclose(np.linalg.norm(x,axis=1),1)
        np.save(D/'x-tmp.npy',x)
        (D/'x-tmp.npy').replace(D/'x.npy')
    x=np.load(D/'x.npy',mmap_mode='r')
    return x,y,fold
def prepare():
    x,y,f=inputs()
    for name,l,m in archived():
        with np.load(l) as a,np.load(m) as b:
            store(D/('old-'+name+'.npz'),linear=x@a['weight']+a['bias'],moe=moe.predict(x,b)[0])
    old,oy,of,h=history()
    assert not set(h)&set(json.loads((D/'votes.json').read_bytes())['hashes'])
    np.save(D/'old.npy',old[of!=0])
    np.save(D/'oy.npy',oy[of!=0])
    print('Historical training rows',int((of!=0).sum()),int(oy[of!=0].sum()),flush=True)

def dataset(source,j):
    x,y,f=inputs()
    if source=='TIPS':x=x[:,:768]*np.sqrt(2)
    if source=='SigLIP2':x=x[:,768:]*np.sqrt(2)
    tr=(f!=0)&(f!=j)
    a,b=x[tr],y[tr]
    if source=='Combined':
        a=np.vstack((a,np.load(D/'old.npy',mmap_mode='r')))
        b=np.r_[b,np.load(D/'oy.npy')]
    return a,b,x[f==j]
def lin(source,j,weight,grid):
    path=D/f'{source}-w{weight}-{j}.npz'
    if path.exists():return
    x,y,test=dataset(source,j)
    weights=[];bias=[];scores=[]
    for reg in grid:
        w,b=losses.fit(x,y,np.ones(len(x),bool),weight,reg)
        scores.append(losses.correct(test@w+b,weight))
        weights.append(w);bias.append(b)
    store(path,scores=scores,w=weights,b=bias,grid=grid)
def mix(source,j,grid):
    x,y,test=dataset(source,j)
    with np.load(D/f'{source}-w1-{j}.npz') as z:
        i=list(z['grid']).index(.05)
        w,b=z['w'][i],z['b'][i]
    c=x.mean(0);v=moe.basis(x-c)
    xx,z=moe.design(x,c,v)
    initial=np.r_[w,10*(b+c@w)]
    for ix in grid:
        path=D/f'{source}-m{ix}-{j}.npz'
        if path.exists():continue
        k,r,g=moe.config[ix]
        weights,experts=zip(*(moe.train(xx,z,y,initial,k,r,g,seed) for seed in moe.seeds))
        model=dict(center=c,basis=v,w=np.array(weights),a=np.array(experts))
        s,p=moe.predict(test,model)
        store(path,scores=s,routing=p.std(axis=1).mean(),**model)
def cv(source,name,idx=None):
    data=np.load(D/'split.npz')
    y,f=data['y'],data['fold']
    pred=np.zeros(len(y));routing=[]
    for j in range(1,5):
        with np.load(D/f'{source}-{name}-{j}.npz') as z:
            pred[f==j]=z['scores'] if idx is None else z['scores'][idx]
            if idx is None:routing.append(float(z['routing']))
    return losses.evaluate(y[f!=0],pred[f!=0]),float(np.mean(routing)) if routing else None
def linear_jobs(fresh=True):
    for src in ['Grammar','Combined','TIPS','SigLIP2']:
        if fresh and src=='Combined':continue
        for weight in ([1,2,4,8,16,22,0] if src=='Grammar' else [1]):
            yield src,weight
def fit(fresh=True):
    if fresh:inputs()
    else:prepare()
    sources=['Grammar'] if fresh else ['Combined','Grammar']
    with ProcessPoolExecutor(3 if fresh else 4) as pool:
        def batch(jobs):
            for f in as_completed(jobs):
                f.result();print('Done',jobs[f],flush=True)
        batch({pool.submit(lin,src,j,1,regs):(src,j) for src in sources for j in range(1,5)})
        jobs={}
        for j in range(1,5):
            for src in sources:
                if not fresh:jobs[pool.submit(mix,src,j,range(len(moe.config)))]=(src,'experts',j)
        for src,w in linear_jobs(fresh):
            if w!=1 or src in ('TIPS','SigLIP2'):
                for j in range(1,5):jobs[pool.submit(lin,src,j,w,regs)]=(src,w,j)
        batch(jobs)
        if fresh:batch({pool.submit(mix,'Grammar',j,range(len(moe.config))):('experts',j) for j in range(1,5)})
        plan={}
        jobs={}
        for src,w in linear_jobs(fresh):
            key=f'{src}-w{w}'
            search=[cv(src,f'w{w}',i)[0] for i in range(len(regs))]
            best=min(range(len(regs)),key=lambda i:search[i]['loss'])
            plan[key]=dict(cv=search,reg=regs[best],idx=best)
            jobs[pool.submit(lin,src,0,w,regs)]=key
        batch(jobs)
        jobs={}
        for src in sources:
            search=[cv(src,f'm{i}') for i in range(len(moe.config))]
            for k in (2,4):
                valid=[i for i,(m,r) in enumerate(search) if moe.config[i][0]==k and r>.05]
                if not valid:valid=[i for i,c in enumerate(moe.config) if c[0]==k]
                best=min(valid,key=lambda i:search[i][0]['loss'])
                key=f'{src}-moe{k}'
                plan[key]=dict(cv=search,idx=best,config=moe.config[best])
                jobs[pool.submit(mix,src,0,[best])]=key
        batch(jobs)
        (D/('fresh-plan.json' if fresh else 'plan.json')).write_text(json.dumps(plan))
if __name__=='__main__':fit('--include-history' not in sys.argv)
