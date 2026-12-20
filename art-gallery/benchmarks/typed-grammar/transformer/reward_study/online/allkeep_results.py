"""Offline all-image keeper experiment. Run from reward_study."""
import json,hashlib
from pathlib import Path
import numpy as np
from tiers import parse_tiers
from rank_solver import solve

base=Path('online')
d=base/'allkeep1250'
out=Path('../../../../dist/graph-training/rloo/online-allkeep1250')
read=lambda p:json.loads(p.read_text())
v=read(Path.home()/'Downloads/artwork-round-allkeep1250-tiers-40.json')
p=read(d/'plan.json')
m=read(d/'groups.json')
assert m==read(out/'groups.json')
g,y,w,k=parse_tiers(v,m,'prodegal-online-round-allkeep1250-tiers-v1')
assert len(g)==40 and np.array_equal(k[:,0],np.arange(160))
f=np.load(d/'full_features.npz')
for i,row in enumerate(p):
    for j,r in enumerate(row['items']):
        h=hashlib.sha256((out/'detail'/(r['key']+'.webp')).read_bytes()).hexdigest()
        assert f['keys'][4*i+j]==r['key']==m[i]['images'][j].split('/')[-1]
        assert h==m[i]['detailHashes'][j]==f['hashes'][4*i+j]
(d/'votes.json').write_text(json.dumps(v))
z=np.load(base/'spatial1250/split.npz')
n=len(z['x'])
x=np.hstack([np.vstack([z['x'],f['x']]),np.vstack([np.load(base/'spatial1250/pooled.npy'),f['sig']])]).astype(float)/np.sqrt(2)
a,b=np.vstack([z['g'],g+n]).transpose(2,0,1)
Y,W=np.vstack([z['y'],y]),np.vstack([z['w'],w])
held=np.array([r['reserved'] for r in p])
kind=np.array([r['kind'] for r in p])
fam=np.r_[z['family'],[r.get('family',400+i) for i,r in enumerate(p)]]
train=np.r_[~np.isin(z['family'],read(d/'reserved.json')),~held]
assert not set(fam[train])&set(fam[~train]) and held.sum()==15
fold=np.r_[z['fold'],[int(z['fold'][np.flatnonzero(z['family']==r['family'])[0]]) if 'family' in r else i%10 for i,r in enumerate(p)]]
ordinary=z['ordinary']&train[:-40]
T=k[:,1].reshape(40,4)
tiers=np.array([q['tiers'] for q in v['votes']])
top=tiers==tiers.min(1,keepdims=True)
anchor=np.array([['anchor' in r for r in q['items']] for q in p])
direct=anchor.ravel()[a[-40:]-n]|anchor.ravel()[b[-40:]-n]
print('sets',train.sum(),ordinary.sum(),'yes',T.sum(),T[held].sum(),'below',T[~top].sum(),(~top).sum(),'reconfirmed',T[anchor].sum())
for name in np.unique(kind):
    q=kind==name
    print(name,T[q].sum(),q.sum()*4,((T[q].sum(1))==0).sum(),(y[q]==1).sum())
    if name=='disagreement':
        old=np.array([r.get('scores',[0,0]) for row in p for r in row['items']])
        du=old[g[q,:,0]]-old[g[q,:,1]]
        print('original heads',(du[y[q]==1]>0).sum(0))
print('direct',[(int((anchor.ravel()[g[:,:,j]]&direct&(y==1)).sum())) for j in [0,1]],'tied',(direct&(y==.5)).sum())
def fit(mask,alpha):
    design=(x[a[mask]]-x[b[mask]]).reshape(-1,x.shape[1])
    target=Y[mask].ravel()
    wt=W[mask].ravel()
    images=np.repeat(mask[-40:],4)
    xx=x[n:][images]
    t=T.ravel()[images]
    if alpha:
        zz=np.vstack([np.pad(design,((0,0),(0,1))),np.c_[xx-xx.mean(0),np.full(len(t),.12)]])
        u=solve(zz,np.r_[target,t],np.r_[wt,np.full(len(t),alpha)],np.r_[np.full(x.shape[1],.125),0])
        return x@u[:-1]+.12*u[-1]-xx.mean(0)@u[:-1]
    scores=x@solve(design,target,wt,np.full(x.shape[1],.125))
    lo,hi=-50,50
    for _ in range(50):
        mid=(lo+hi)/2
        if (1/(1+np.exp(-scores[n:][images]-mid))).mean()>t.mean():hi=mid
        else:lo=mid
    return scores+mid
def stats(u,t,wt):
    return [int((u[t==1]>0).sum()),int((t==1).sum()),round(float(np.average(np.logaddexp(0,u)-t*u,weights=wt)),4)]
def evaluate(s,mask):
    u=s[g[:,:,0]]-s[g[:,:,1]]
    sel=mask[:,None]&direct
    t=T[mask].ravel()
    l=s.reshape(-1,4)[mask].ravel()
    diff=l[t==1,None]-l[t==0]
    return dict(rank=stats(u[mask],y[mask],w[mask]),hard=stats(u[sel],y[sel],w[sel]),auc=round(float((diff>0).mean()),4),bce=round(float(np.mean(np.logaddexp(0,l)-t*l)),4),byKind={name:stats(u[q],y[q],w[q]) for name in np.unique(kind) if (q:=mask&(kind==name)).any()})
results=[]
for alpha in [0,1,4]:
    s=fit(train,alpha)
    r=evaluate(s[n:],held)
    cv=np.zeros_like(z['y'])
    for j in range(10):
        mask=train&(fold!=j)
        test=ordinary&(z['fold']==j)
        assert not set(fam[mask])&set(z['family'][test])
        sc=fit(mask,alpha)
        cv[test]=sc[z['g'][test,:,0]]-sc[z['g'][test,:,1]]
    r.update(alpha=alpha,ordinary=stats(cv[ordinary],z['y'][ordinary],z['w'][ordinary]))
    print(r,flush=True)
    r['scores']=s[n:].reshape(-1,4).tolist()
    results.append(r)
data=dict(results=results,sets=[dict(kind=row['kind'],held=row['reserved'],anchor=anchor[i].tolist(),tiers=q['tiers'],keep=T[i].tolist(),images=q['images']) for i,(row,q) in enumerate(zip(p,v['votes']))])
(out/'results.json').write_text(json.dumps(data,allow_nan=False))
