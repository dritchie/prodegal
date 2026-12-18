"""Chronological and whole-ballot-set CV for the TIPS-only reward."""
import json,numpy as np
from pathlib import Path
from compare_heads import kernel_scores
from diagnostics import loss
d=Path('online/feedback')
meta=json.loads((d/'report.json').read_text())
x=np.load(d/'train.npy')
g=np.load(d/'head.npz')['groups']
k=x@x.T
idx=np.arange(len(g))
folds=np.array_split(np.random.default_rng(742).permutation(idx),5)
n=len(g)-sum(s['updated']['sets'] for s in meta['studies'])
later=[]
for s in meta['studies']:
    end=n+s['updated']['sets']
    if s['step']>=775:later.append((idx[:n],idx[n:end]))
    n=end
rows=[]
for l2 in [1,.5,.25,.125,.0625,.03125,.015625]:
    def margins(train,test):
        y=kernel_scores(k,g[train],l2)
        a,b=g[test].transpose(2,0,1)
        return y[a]-y[b]
    cv=np.vstack([margins(np.delete(idx,f),f) for f in folds])
    tests=[margins(*pair) for pair in later]
    m=np.vstack(tests)
    if l2==1:base=m
    delta=(np.logaddexp(0,-m)-np.logaddexp(0,-base)).mean(1)
    ci=np.quantile(delta[np.random.default_rng(655).integers(len(m),size=(10000,len(m)))].mean(1),[.025,.975])
    q=dict(l2=l2,train=loss(margins(idx,idx)),cv=loss(cv),hits=int((cv>0).sum()),forward=loss(m),correct=int((m>0).sum()),sets=len(m),adaptive=loss(tests[-1]),ci=ci.tolist(),losses=[loss(t) for t in tests])
    print(q,flush=True)
    rows.append(q)
(d/'regularization.json').write_text(json.dumps(dict(rankings=len(g),rows=rows)))
