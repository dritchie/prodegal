from grammar_robust import x,f,y,ids,D
from grammar_spatial_audit import wt
import numpy as np,json
S=D.parent/'grammar_spatial'
out=D.parents[5]/'dist/graph-training/rloo/keeper-e10'
tr=np.flatnonzero(f!=0);te=np.flatnonzero(f==0)
pos=te[y[te]==1]
peers=tr[(x[pos]@x[tr].T).argsort(1)[:,-25:]]
rare=y[peers].sum(1)<=1
print('rare',rare.sum())
def metrics(s,i):
    t=y[i][(-s[i]).argsort()]
    return [(t.cumsum()/np.arange(1,len(i)+1))[t==1].mean(),(np.logaddexp(0,s[i])-y[i]*s[i]).mean()]
rows={};half=[]
for seed in range(16):
    a=np.load(S/f'curve-{seed}.npz')
    np.testing.assert_array_equal(a['ids'],ids)
    for n,s in zip(a['sizes'],a['s']):
        train=a['order'][:n]
        r=((s[te].argsort().argsort()+.5)/len(te))[y[te]==1]
        rows.setdefault(int(n),[]).append([y[train].sum(),*metrics(s,train),*metrics(s,te),np.sort(r)[:14].mean(),(r<.5).sum(),r[rare].mean(),r[~rare].mean(),(r[rare]<.5).sum()])
        if n==4862:half.append(s)
        if n==len(tr):full=s
def boot(s):
    order=(-s[te]).argsort()
    w=wt[:1000,order]
    t=y[te][order]==1
    hit=w[:,t]
    ap=(hit*hit.cumsum(1)/np.maximum(w.cumsum(1)[:,t],1)).sum(1)/hit.sum(1)
    loss=wt[:1000]@(np.logaddexp(0,s[te])-y[te]*s[te])/wt[:1000].sum(1)
    return np.stack([ap,loss])
delta=boot(full)-np.mean([boot(s) for s in half],0)
ci=np.percentile(delta,[2.5,97.5],axis=1).T
print(ci)
for n,a in rows.items():print(n,np.round(np.mean(a,0),4),np.round(np.std(a,0)[3:6],4))
(out/'grammar-curve.json').write_text(json.dumps(dict(rows=rows,ci=ci.tolist(),rare=int(rare.sum())),default=float))
