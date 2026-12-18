"""Offline BT comparison. Run from reward_study after refit_feedback.py."""
import json
from pathlib import Path
import numpy as np
from diagnostics import loss

def run(x,g,train,test,width,skip,seed):
    a,b=g[train].reshape(-1,2).T
    i,j=g[test].reshape(-1,2).T
    x=x-x[np.unique([a,b])].mean(0)
    rng=np.random.default_rng(seed)
    w=rng.normal(size=(x.shape[1],width)).astype('f')*.25
    bias=np.zeros(width,'f')
    v=rng.normal(size=width).astype('f')/np.sqrt(float(width))
    u=np.zeros(x.shape[1],'f')
    params=[w,bias,v,u]
    m=[np.zeros_like(p) for p in params]
    s=[p.copy() for p in m]
    for t in range(121):
        z=x@w+bias
        h=np.tanh(.79788456*(z+.044715*z**3))
        y=.5*z*(1+h)
        score=y@v+x@u
        margin=score[a]-score[b]
        if t in (0,5,10,20,30,40,60,80,120):
            yield t,loss(margin),(score[i]-score[j]).reshape(-1,5)
        d=-1/(1+np.exp(margin))/len(a)
        grad=(np.bincount(a,d,len(x))-np.bincount(b,d,len(x))).astype('f')
        dz=(grad[:,None]*v)*.5*(1+h+z*(1-h*h)*.79788456*(1+.134145*z*z))
        grads=[x.T@dz,dz.sum(0),y.T@grad,(x.T@grad)*skip]
        for p,l,r,q in zip(params,m,s,grads):
            l*=.9
            l+=.1*q
            r*=.999
            r+=.001*q*q
            p-=.025*(l/(1-.9**(t+1))/(np.sqrt(r/(1-.999**(t+1)))+1e-8)+.01*p)

if __name__=='__main__':
    d=Path('online/feedback')
    report=json.loads((d/'report.json').read_text())
    x=np.load(d/'train.npy').astype('f')
    g=np.load(d/'head.npz')['groups']
    ids=np.arange(len(g))
    folds=[(np.delete(ids,f),f) for f in np.array_split(np.random.default_rng(742).permutation(ids),5)]
    n=len(g)-sum(s['updated']['sets'] for s in report['studies'])
    later=[]
    for study in report['studies']:
        end=n+study['updated']['sets']
        if study['step']>=775:later.append((ids[:n],ids[n:end]))
        n=end
    rows=[]
    for width in [16,32,64]:
        for skip in [False,True]:
            metrics={}
            for seed in [42,43,44]:
                for kind,splits in [('cv',folds),('forward',later),('train',[(ids,ids)])]:
                    for train,test in splits:
                        for t,_,pred in run(x,g,train,test,width,skip,seed):
                            metrics.setdefault(t,{}).setdefault(kind,{}).setdefault(seed,[]).append(pred)
            for t,vals in metrics.items():
                row=dict(width=width,skip=skip,t=t)
                for kind,results in vals.items():
                    p=np.stack([np.vstack(r) for r in results.values()])
                    row[kind]=loss(p)
                    row[kind+'Acc']=float((p>0).mean())
                    row[kind+'SD']=float(np.std([loss(q) for q in p]))
                rows.append(row)
                print(width,skip,t,*[round(row[k],4) for k in ('train','cv','forward','forwardAcc')],flush=True)
    (d/'mlp.json').write_text(json.dumps(dict(step=study['step'],sets=len(g),rows=rows)))
    (Path('../../../../dist/graph-training/rloo')/'mlp.json').write_bytes((d/'mlp.json').read_bytes())
