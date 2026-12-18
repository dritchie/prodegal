"""Exploratory comparison of linear and degree-two kernel BT heads. No policy changes."""
import numpy as np
from diagnostics import loss
from fit import fit

def kernel_scores(kernel,g,l2):
    # Represent the weight as a linear combination of preferred minus
    # dispreferred examples in feature space. K(x,y)=(x.y)^2 represents xx^T.
    a,b=g.reshape(-1,2).T
    dx=kernel[:,a]-kernel[:,b]
    gram=np.ascontiguousarray(dx[a]-dx[b])
    rate=1/(l2+.25*np.linalg.norm(gram))
    coef=np.zeros(len(a))
    previous=coef.copy()
    momentum=(1-np.sqrt(l2*rate))/(1+np.sqrt(l2*rate))
    for i in range(10000):
        delta=1/(1+np.exp(gram@coef))-l2*coef
        if np.linalg.norm(delta)<1e-7:return dx@coef
        candidate=coef+rate*delta
        coef=candidate+momentum*(candidate-previous)
        previous=candidate
    raise ArithmeticError('Kernel head failed to converge')

def compare(x,g,studies):
    folds=np.array_split(np.random.default_rng(742).permutation(len(g)),5)
    k=x@x.T
    rows=[]
    holdouts=[]
    n=len(g)-sum(s['updated']['sets'] for s in studies)
    assert n==223
    for s in studies:
        m=n+s['updated']['sets']
        if s['step']>=775:holdouts.append((g[:n],g[n:m]))
        n=m
    linear={}
    for name in ['linear','quadratic']:
        for l2 in [4.,1.,.25,.0625,.015625]:
            def scores(train):
                return kernel_scores(k if name=='linear' else k*k,train,l2)
            def margins(train,test):
                y=scores(train)
                a,b=test.reshape(-1,2).T
                return (y[a]-y[b]).reshape(-1,5)
            preds=np.empty((len(g),5))
            for f in folds:preds[f]=margins(np.delete(g,f,axis=0),g[f])
            later=np.vstack([margins(train,test) for train,test in holdouts])
            if name=='linear' and l2==1:
                assert sum(s['updated']['correct'] for s in studies if s['step']>=775)==int((later>0).sum())
                assert np.allclose(x@fit(x,g),scores(g),atol=1e-6)
            q=dict(name=name,l2=l2,train=loss(margins(g,g)),valid=loss(preds),accuracy=float((preds>0).mean()),forward=loss(later),forwardN=len(later))
            q['laterAcc']=float((later>0).mean())
            if name=='linear':
                linear[l2]=later
                if l2==1:
                    q['scaled']=dict(valid=loss(preds*1.5),later=loss(later*1.5))
            else:
                delta=(np.logaddexp(0,-later)-np.logaddexp(0,-linear[l2])).mean(1)
                q['diffSE']=float(delta.std(ddof=1)/np.sqrt(len(delta)))
            print(q,flush=True)
            rows.append(q)
    return rows
if __name__=='__main__':
    import json
    from pathlib import Path
    d=Path('online/feedback')
    h=np.load(d/'head.npz')
    rows=compare(np.load(d/'train.npy'),h['groups'],json.loads((d/'report.json').read_text())['studies'])
    report=json.loads((d/'report.json').read_text())
    experiment=dict(step=report['studies'][-1]['step'],rankings=len(h['groups']),rows=rows)
    (d/'capacity.json').write_text(json.dumps(experiment))
