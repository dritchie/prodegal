"""Nested family-held-out keeper prediction on all-image ballots."""
from reg500 import X,G,A,B,F,Y,W,D,base,read,solve,splits,parse_tiers
import json,numpy as np
from pathlib import Path
d=base/'binary500'
web=Path('../../../../dist/graph-training/rloo/binary500')
for path in (d,web):path.mkdir(exist_ok=True,parents=True)
studies='fresh00 blind250 blind500 blind750 adaptive750 keeper750 blind1000 keeper1000 blind1250 keeper1250 corrective1250 balanced1250 allkeep1250 dual250 dual500'.split()
N=len(X)
t=np.full(N,-1)
source=np.zeros(N,int)
role=np.full(N,'legacy',dtype='<U16')
anchor=np.zeros(N,bool)
hashes=[];names=[]
offset=0
for i,name in enumerate(studies):
    folder=base/name
    groups=read(web.parent/f'online-{name}/groups.json')
    ballot=read(Path.home()/f'Downloads/artwork-round-{name}-tiers-{len(groups)}.json')
    g,y,w,k=parse_tiers(ballot,groups,f'prodegal-online-round-{name}-tiers-v1')
    features=np.load(folder/'full_features.npz')
    end=offset+4*len(groups)
    hashes.extend(features['hashes'])
    names.extend([image for group in groups for image in group['images']])
    assert np.allclose(X[offset:end,:768]*np.sqrt(2),features['x'])
    source[offset:end]=i
    t[offset+k[:,0]]=k[:,1]
    if i>=12:
        for j,p in enumerate(read(folder/'plan.json')):
            part=slice(offset+4*j,offset+4*j+4)
            role[part]=p['kind']
            anchor[part]=['anchor' in r for r in p['items']]
    offset=end
assert offset==N
family=np.full(N,-1)
for g,f in zip(G,F):family[g.ravel()]=f
eligible=(family>=0)&(t>=0)
recent=source>=12
new=recent&~anchor&eligible
keys=np.unique(hashes,return_inverse=True)[1]
assert len(set(keys[new]))==new.sum() and not set(keys[new])&set(keys[~recent])
for k in set(keys[eligible]):assert len(set(family[keys==k]))==1
modes={'fresh':new,'anchors':recent&eligible,'mixed':eligible&(recent|np.isin(source,[1,2,3,4,6,8])),'all':eligible}
if __name__=='__main__':
    for name,q in {**modes,'repeat':anchor&eligible,'random':new&(role=='random')}.items():print(name,q.sum(),t[q].sum(),len(set(keys[q])),len(set(family[q])))
regs=[.03125,.125,.5,2.,8.]
labels=['early','rank',*modes,'blend','stack','prior']
def raw(train,save=False):
    mask=np.isin(F,train)
    tr=np.isin(family,train)
    assert np.array_equal(tr[A[:,0]],mask)
    steps=[]
    u=solve(D[mask.repeat(6)],Y[mask].ravel(),W[mask].ravel(),np.full(X.shape[1],.125),lambda i,v:steps.append(v))
    heads=[steps[1],u]
    for m in modes.values():
        q=tr&m
        # Repeated verdicts on an image share a single unit of weight.
        wt=1/np.bincount(keys[q])[keys[q]]
        mat=np.c_[X[q]-np.average(X[q],axis=0,weights=wt),np.full(q.sum(),.15)]
        for reg in regs:
            head=solve(mat,t[q],wt,np.r_[np.full(X.shape[1],reg),0])
            heads.append(head[:-1])
    heads=np.stack(heads)
    # Center relative scores on training candidates only.
    scores=X@heads.T
    scores-=scores[new&tr].mean(0)
    if save:np.save(d/'heads.npy',heads)
    return scores
def calibrate(x,y):
    if x.ndim==1:x=x[:,None]
    # Ridge logistic stacking on inner out-of-fold predictions.
    u=solve(np.c_[x,np.ones(len(x))],y,np.ones(len(y)),np.r_[np.ones(x.shape[1]),0])
    return u
def predict(inside,outside,train):
    y=t[train]
    z=inside[train]
    mu=z.mean(0)
    sd=np.maximum(z.std(0),1e-6)
    z=(z-mu)/sd
    test=(outside-mu)/sd
    best=[0,1]
    for i in range(len(modes)):
        ids=np.arange(len(regs))+2+i*len(regs)
        # Choose by inner discrimination with fixed direction.
        pos=z[y==1][:,ids];neg=z[y==0][:,ids]
        best.append(ids[np.argmax((pos[:,None,:]>neg).mean((0,1)))])
    coef=[]
    for j in best:
        u=calibrate(z[:,j],y)
        if u[0]<0:u=np.array([1e-6,np.log(y.mean()/(1-y.mean()))])
        coef.append(u)
    coef=np.array(coef)
    def apply(x):
        return x[:,best]*coef[:,0]+coef[:,1]
    pred=apply(test)
    # Fixed blend and fitted blend use the clean classifier and early ranking head.
    pair=[0,2]
    stack=calibrate(z[:,pair],y)
    logits=np.c_[pred,pred[:,pair].mean(1),test[:,[best[j] for j in pair]]@stack[:-1]+stack[-1],np.full(N,np.log(y.mean()/(1-y.mean())))]
    return logits,dict(best=best,mu=mu,sd=sd,coef=coef,stack=stack)
def run(fold,rep):
    cache={}
    def get(*ids):
        key=tuple(sorted(ids))
        if key not in cache:cache[key]=raw(np.unique(F[~np.isin(fold,key)]))
        return cache[key]
    output=np.zeros((N,len(labels)))
    inner=np.zeros((N,2+len(regs)*len(modes)))
    choices=[]
    for outer in range(5):
        test=np.isin(family,F[fold==outer])
        train=new&~test
        assert not set(keys[test])&set(keys[train])
        inside=np.zeros_like(inner)
        for val in range(5):
            if val==outer:continue
            ix=np.isin(family,F[fold==val])
            inside[ix]=get(outer,val)[ix]
        outside=get(outer)
        inner[test]=outside[test]
        pred,c=predict(inside,outside,train)
        output[test]=pred[test]
        choices.append(c['best'])
    np.savez(d/f'cv{rep}.npz',out=output,inner=inner,choices=choices)
    print(rep,choices,flush=True)
if __name__=='__main__':
    for j,fold in enumerate(splits):
        if not (d/f'cv{j}.npz').exists():run(fold,j)
