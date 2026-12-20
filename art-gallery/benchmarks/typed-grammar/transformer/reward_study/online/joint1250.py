"""Joint weighted BT and explicit keeper BCE. Run from reward_study, no production writes."""
from pathlib import Path
import json,numpy as np
from tiers import parse_tiers
from rank_solver import solve
D=Path('online/joint1250')
D.mkdir(exist_ok=True)
root=Path('../../../../dist/graph-training/rloo')
dest=root/'joint1250'
dest.mkdir(exist_ok=True)
s=Path('online/spatial1250')
z=np.load(s/'split.npz')
X,G,Y,W,ok,kind,ordinary,fold,family=[z[k] for k in ('x','g','y','w','ok','kind','ordinary','fold','family')]
a,b=G.transpose(2,0,1)
read=lambda p:json.loads(p.read_text())
studies='fresh00 blind250 blind500 blind750 adaptive750 keeper750 blind1000 keeper1000 blind1250 keeper1250 corrective1250 balanced1250'.split()
offset=0;labels=[];roles=[];digests=[];counts=[];groups=[]
for i,study in enumerate(studies):
    folder=Path('online')/study
    manifest=read(root/('online-'+study)/'groups.json')
    ballot=read(Path.home()/f'Downloads/artwork-round-{study}-tiers-{len(manifest)}.json')
    g,y,w,k=parse_tiers(ballot,manifest,'prodegal-online-round-'+study+'-tiers-v1')
    q=len(g); ix=slice(len(groups),len(groups)+q)
    assert np.array_equal(G[ix],g+offset) and np.array_equal(y,Y[ix]) and np.allclose(w,W[ix])
    groups.extend([i]*q)
    h=np.load(folder/'full_features.npz')
    assert np.allclose(X[offset:offset+len(h['x'])],h['x'])
    digests.extend(h['hashes'])
    roles.extend([r['kind'] for p in read(folder/'plan.json') for r in p['items']] if i>=10 else ['other']*len(h['x']))
    counts.append([study,int(k[:,1].sum()),int(len(k)-k[:,1].sum())])
    labels.extend((int(j+offset),int(t),i) for j,t in k)
    offset+=len(h['x'])
assert offset==len(X)
idx,t,source=np.array(labels).T
group=np.array([np.flatnonzero(a[:,0]//4==i//4).item() for i in idx])
assert np.array_equal(np.array(groups)[group],source)
eligible=np.isin(source,[1,2,3,4,6,8])
key=np.unique(np.array(digests)[idx],return_inverse=True)[1]
for k in np.unique(key):
    assert len(set(family[group[key==k]]))==1
roles=np.array(roles)
direct=((roles[a]=='keeper')&(roles[b]=='high'))|((roles[a]=='high')&(roles[b]=='keeper'))
print(counts,len(t),len(set(key)),sum(ok[group]),sum(eligible&ok[group]),flush=True)

def fit(x,mask,mode,scale):
    z=(x[a[mask]]-x[b[mask]]).reshape(-1,x.shape[1])
    y=Y[mask].ravel();w=W[mask].ravel()
    train=mask[group]
    if mode in ('mixed','thresholds'):train &= eligible
    freq=np.bincount(key[train],minlength=key.max()+1)
    weight=np.ones(train.sum()) if mode=='raw' else 1/freq[key[train]]
    center=np.average(x[idx[train]],axis=0,weights=weight)
    if mode=='thresholds':
        levels=np.unique(source[train])
        extra=(source[:,None]==levels).astype(float)*.2
    else:extra=np.full((len(t),1),.12)
    p=extra.shape[1]
    if scale:
        z=np.vstack([np.pad(z,((0,0),(0,p))),np.c_[x[idx[train]]-center,extra[train]]])
        y=np.r_[y,t[train]];w=np.r_[w,scale*weight]
        u=solve(z,y,w,np.r_[np.full(x.shape[1],.125),np.zeros(p)])
        scores=x@u[:-p]
        logits=scores[idx]-center@u[:-p]+extra@u[-p:]
    else:
        scores=x@solve(z,y,w,np.full(x.shape[1],.125))
        # Fit only a threshold to rank-only training scores.
        bias=solve_offset(scores[idx[train]],t[train],weight)
        logits=scores[idx]+bias
    return scores,logits
def solve_offset(s,y,w):
    l,r=-100,100
    for _ in range(48):
        mid=(l+r)/2
        if (w@(1/(1+np.exp(-s-mid))-y))>0:r=mid
        else:l=mid
    return (l+r)/2
def rankstats(m,mask):
    sel=(Y==1)&mask[:,None]
    loss=(np.logaddexp(0,m)-Y*m)*W
    return dict(hits=int((m[sel]>0).sum()),n=int(sel.sum()),loss=float(loss[mask].sum()/W[mask].sum()))
def binary(s,logits,ix):
    u=s[ix];l=logits[ix];y=t[ix]
    diff=u[y==1,None]-u[y==0]
    return dict(auc=float(((diff>0)+.5*(diff==0)).mean()),loss=float((np.logaddexp(0,l)-l*y).mean()),n=len(y),yes=int(y.sum()))
def run(name,x,mode,scale):
    keyname=f'{name}-{mode}-{scale}'
    path=D/(keyname+'.npz')
    if not path.exists():
        scores,_=fit(x,ok,mode,scale)
        cv=np.zeros_like(scores);lc=np.zeros(len(t))
        for i in range(10):
            mask=ok&(fold!=i)
            test=ok&(fold==i)
            assert not set(family[mask])&set(family[test])
            sc,l=fit(x,mask,mode,scale)
            ids=np.unique(G[test]);cv[ids]=sc[ids];lc[test[group]]=l[test[group]]
        np.savez(path,scores=scores,cv=cv,lc=lc)
    z=np.load(path);scores,cv,lc=z['scores'],z['cv'],z['lc']
    m=scores[a]-scores[b];mc=cv[a]-cv[b]
    result=dict(name=name,mode=mode,weight=scale,ordinary=rankstats(mc,ordinary),
        train=rankstats(m,ok),held=rankstats(m,~ok&(kind!=0)),keeper=binary(cv[idx],lc,eligible&ok[group]))
    for label,ma in [('fit',ok),('transfer',~ok)]:
        ix=ma[:,None]&direct&(Y==1)
        result[label]=dict(n=int(ix.sum()),hits=int((m[ix]>0).sum()),picks=int(((m[ix]>0)==(roles[a[ix]]=='keeper')).sum()))
    print(keyname,result['ordinary']['hits'],round(result['ordinary']['loss'],3),result['fit']['hits'],result['transfer']['hits'],round(result['held']['loss'],3),round(result['keeper']['auc'],3),flush=True)
    return result
sig=np.load(s/'pooled.npy').astype(float)
results=[]
for name,x in [('TIPS',X),('SigLIP2',sig),('Combined',np.hstack([X,sig])/np.sqrt(2))]:
    for mode,values in [('rank',[0]),('raw',[1]),('all',[.25,1,4]),('mixed',[.25,1,4]),('thresholds',[1])]:
        for scale in values:results.append(run(name,x,mode,scale))
yes,no=[np.flatnonzero(eligible&ok[group]&(t==v)) for v in (1,0)]
i,j=np.where((source[yes,None]==source[no])&(fold[group[yes],None]==fold[group[no]]))
roots,inv=np.unique(family[ordinary],return_inverse=True)
boot=np.random.default_rng(1250).integers(len(roots),size=(10000,len(roots)))
den=np.bincount(inv,weights=W[ordinary].sum(1))[boot].sum(1)
for r in results:
    cv=np.load(D/"{name}-{mode}-{weight}.npz".format(**r))['cv']
    gap=cv[idx[yes[i]]]-cv[idx[no[j]]]
    r['keeper']['matched']=float(((gap>0)+.5*(gap==0)).mean())
    u=cv[a]-cv[b]
    loss=((np.logaddexp(0,u)-Y*u)*W).sum(1)[ordinary]
    if r['mode']=='rank': base=loss
    delta=np.bincount(inv,weights=loss-base)[boot].sum(1)/den
    r['ci']=np.quantile(delta,[.025,.975]).tolist()
    if r['weight'] in (0,1): print(r['name'],r['mode'],r['keeper']['matched'],r['ci'])
print(len(i),len(roots),sum(len(set(t[key==k]))>1 for k in set(key)))
(dest/'data.json').write_text(json.dumps(dict(results=results,counts=counts,matched=len(i)),allow_nan=False))
