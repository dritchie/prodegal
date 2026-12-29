"""From online/. Copy Kalachakra pilot50/initial/rows.gz to epoch9-node-scores/initial.gz."""
import gzip,csv,json
from pathlib import Path
import numpy as np
from scipy.stats import rankdata
from operation_groups import family
base=Path('../../../../../dist/graph-training/rloo/keeper-e10')
out=base/'epoch9-node-scores'
files=[Path('epoch9-node-scores/initial.gz')]
for d in ['grammar_pilot50','grammar_pilot250']:
    assert json.load(open(d+'/frozen.json'))['head']=='cab71914ee784b254e96cb3d2dd7db8787a784a514c51a3e420cf3463821e1d5'
    files.extend(Path(d)/'initial'/f'eval{i}'/'rows.gz' for i in range(4))
rows=[]
for i,p in enumerate(files):
    batch=json.load(gzip.open(p))
    assert len(batch)==128
    rows.extend(dict(r,batch=i) for r in batch if 'q' in r)
y=np.array([r['q'] for r in rows])
n=len(y)
length=np.array([len(r['ops']) for r in rows])
assert all(r['nodes']==len(r['ops']) for r in rows)
ops=sorted({k[3:] for k in json.load(open('grammar-frequencies.json')) if k.startswith('op/')}|{k for r in rows for k in r['ops']})
labels=[('Family',k) for k in sorted(set(map(family,ops)))]+[('Exact',k) for k in ops]
keys=[(set(map(family,r['ops'])),set(r['ops'])) for r in rows]
X=np.array([[k in row[t=='Exact'] for t,k in labels] for row in keys],float)
def center(a):return a-a.mean(0)
def corr(x,y):
    x,y=center(x),center(y)
    return x.T@y/np.maximum(1e-15,np.linalg.norm(x,axis=0)*np.linalg.norm(y))
r=corr(X,y);rho=corr(X,rankdata(y))
def residual(a):
    b=a.copy()
    for l in np.unique(length):
        mask=length==l
        b[mask]=center(a[mask])
    return b
partial=corr(residual(X),residual(y))
rng=np.random.default_rng(426)
obs=np.abs(X.T@center(y))
count=np.zeros(len(labels))
for _ in range(40):
    perm=rng.permuted(np.broadcast_to(center(y),(500,n)),axis=1)
    count+=(np.abs(perm@X)>=obs-1e-10).sum(0)
p=(count+1)/20001
valid=(X.sum(0)>0)&(X.sum(0)<n)
order=np.where(valid)[0];order=order[np.argsort(p[order])]
adj=np.ones(len(p))
adj[order]=np.minimum(1,np.minimum.accumulate((p[order]*len(order)/np.arange(1,len(order)+1))[::-1])[::-1])
data=[]
for j,(t,k) in enumerate(labels):
    mask=X[:,j].astype(bool)
    a,b=y[mask],y[~mask]
    d=dict(view=t,node=k,present=len(a),absent=len(b),mean_with=100*a.mean() if len(a) else None,mean_without=100*b.mean() if len(b) else None)
    d.update({name:None for name in ['gap_pp','r','rank_r','size_r','adjusted_p','median_with','median_without','top_decile_pct']})
    if valid[j]:
        d.update(gap_pp=100*(a.mean()-b.mean()),r=r[j],rank_r=rho[j],size_r=partial[j],adjusted_p=adj[j],median_with=100*np.median(a),median_without=100*np.median(b),top_decile_pct=100*np.mean(a>=np.quantile(y,.9)))
    data.append(d)
result=dict(n=n,total=128*len(files),mean=y.mean()*100,median=np.median(y)*100,threshold=np.quantile(y,.9)*100,rows=data)
# Mirror the exact training exclusions for the frozen classifier.
from grammar_keeper_groups import records,root
import hashlib
reference=json.loads((base/'continuous9/keeper-groups.json').read_text())
assert hashlib.sha256((root/'grammar_active3/combo_moe10-0.npz').read_bytes()).hexdigest()==reference['head']
train=[]
for name in ('bench','active','active2','active3'):
    original=name=='bench'
    folder=root/('grammar_'+name)
    z=np.load(folder/('split.npz' if original else 'labels.npz'))
    used=z['fold']!=0 if original else z['source']!='test'
    targets=dict(zip(z['ids'][used],z['y'][used]))
    assert len(targets)==used.sum()
    found={}
    for record in records(root/'grammar_live' if original else folder,original):
        key=record['id']
        if key in targets:
            forms=set(node['form'] for node in record['graph'])
            assert found.setdefault(key,forms)==forms
    assert found.keys()==targets.keys(),(name,len(found),len(targets))
    train.extend((set(map(family,ops)),ops,targets[key]) for key,ops in found.items())
v=np.array([r[2] for r in train],float)
assert len(v)==21725 and v.sum()==2513
M=np.array([[k in row[t=='Exact'] for t,k in labels] for row in train],float)
human=corr(M,v)
for j,d in enumerate(data):
    present=M[:,j].astype(bool)
    keeper=100*M[:,j]@v/v.sum()
    if d['view']=='Family':assert np.isclose(keeper/100,reference['groups'].get(d['node'],0))
    nonkeeper=100*present[v==0].mean()
    predicted=100*X[:,j]@y/y.sum()
    d.update(epoch_pct=100*X[:,j].mean(),predicted_pct=predicted,keeper_pct=keeper,distribution_gap=predicted-keeper,
             nonkeeper_pct=nonkeeper,keeper_gap_pp=keeper-nonkeeper,
             reviewed_pct=100*present.mean(),keeper_n=int(v[present].sum()),reviewed_n=int(present.sum()),
             vote_r=human[j] if 0<present.sum()<len(v) else None,
             vote_with=100*v[present].mean() if present.any() else None,
             vote_without=100*v[~present].mean() if (~present).any() else None)
out.with_suffix('.json').write_text(json.dumps(result,allow_nan=False))
with out.with_suffix('.csv').open('w') as f:
    w=csv.DictWriter(f,fieldnames=data[0]);w.writeheader();w.writerows(data)
