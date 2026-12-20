"""Nested set-wise cross-validation of frozen TIPS reward heads. No production writes."""
import numpy as np,json,time
from pathlib import Path
from tiers import fit_tiers
D=Path('online/headstudy750')
D.mkdir(exist_ok=True)
h=np.load('online/blind750/refit.npz')
X,G,Y,W=[h[k] for k in ('x','groups','targets','weights')]
A,B=G.transpose(2,0,1)
Z=np.load('online/blind750/density.npz')
C=np.stack([Z['area'],Z['spread']],1)
assert len(G)==141 and len(X)==640 and (Y==1).sum()==626
Q=np.arange(len(G))
steps=[5,10,20,35,60,100]
methods=['Linear','Quadratic','MLP','Experts','Half','Full']
def loss(m,ix):
    return ((np.logaddexp(0,m)-Y[ix]*m)*W[ix]).sum(-1)/5

def forward(x,u,kind):
    z=x@u[0]+u[1]
    if kind=='Quadratic':
        a,b=np.split(z,2,axis=1)
        return (a*b).sum(1),np.concatenate([b,a],1)
    if kind=='MLP':
        t=np.tanh(z)
        return t@u[2],(1-t*t)*u[2]
    gate,experts=np.split(z,2,axis=1)
    p=np.exp(gate-gate.max(1,keepdims=True));p/=p.sum(1,keepdims=True)
    score=(p*experts).sum(1)
    return score,np.concatenate([p*(experts-score[:,None]),p],1)

def path(kind,tr,te,seed):
    # Full-batch Adam. All heads include a linear path (implicit for the mixture).
    rng=np.random.default_rng(seed)
    ids=np.unique(G[tr])
    x=(X-X[ids].mean(0)).astype('f')
    dim={'Quadratic':16,'MLP':32,'Experts':8}[kind]
    u=[rng.normal(0,.18,(768,dim)).astype('f'),np.zeros(dim,'f')]
    if kind=='MLP':u.append(rng.normal(0,.18,dim).astype('f'))
    if kind!='Experts':u.append(np.zeros(768,'f'))
    first=[np.zeros_like(p) for p in u];second=[p.copy() for p in first]
    a,b=A[tr].ravel(),B[tr].ravel()
    labels=Y[tr].ravel();wt=W[tr].ravel()/W[tr].sum()
    ans=[]
    for t in range(1,max(steps)+1):
        score,j=forward(x,u,kind)
        if kind!='Experts':score+=x@u[-1]
        grad=wt*(np.exp(-np.logaddexp(0,score[b]-score[a]))-labels)
        r=(np.bincount(a,grad,len(x))-np.bincount(b,grad,len(x))).astype('f')
        dz=r[:,None]*j
        grads=[x.T@dz,dz.sum(0)]
        if kind=='MLP':grads.append(np.tanh(x@u[0]+u[1]).T@r)
        if kind!='Experts':grads.append(x.T@r)
        for p,m,v,g in zip(u,first,second,grads,strict=True):
            m*=.9;m+=.1*g;v*=.999;v+=.001*g*g
            p-=.012*np.sqrt(1-.999**t)/(1-.9**t)*m/(np.sqrt(v)+1e-8)
        if t in steps:
            s,_=forward(x,u,kind)
            if kind!='Experts':s+=x@u[-1]
            ans.append(s[A[te]]-s[B[te]])
    return np.stack(ans)

def split(ix,n,seed):
    for te in np.array_split(np.random.default_rng(seed).permutation(ix),n):
        yield np.setdiff1d(ix,te),te

def linear(tr,te):
    base=X@fit_tiers(X,G[tr],Y[tr],W[tr])
    # Train-only linear regression on contrasts between same-set images.
    # Removing this component is an ablation, not the ODIN training objective.
    dc=C[A]-C[B];margin=base[A]-base[B]
    slope=np.linalg.lstsq(dc[tr].reshape(-1,2),margin[tr].ravel(),rcond=None)[0]
    return {k:(margin-f*dc@slope)[te] for k,f in [('Linear',0),('Half',.5),('Full',1)]}

def run():
    rng=np.random.default_rng(871)
    oof={k:np.zeros_like(Y) for k in methods}
    chosen=[];train=[];test=[]
    # Outer five folds plus a chronological test of the last ballot.
    for i,(tr,te) in enumerate([*split(Q,5,909),(Q[:108],Q[108:])]):
        preds=linear(tr,te)
        best={}
        for kind in methods[1:4]:
            risk=np.zeros(len(steps))
            for it,iv in split(tr,3,1000+i):
                m=np.mean([path(kind,it,iv,s) for s in [108,409,815]],0)
                risk+=loss(m,iv).sum(1)
            j=risk.argmin()
            best[kind]=steps[j]
            preds[kind]=np.mean([path(kind,tr,te,s)[j] for s in [108,409,815]],0)
        print(i,best,{k:round(float(loss(v,te).mean()),4) for k,v in preds.items()},flush=True)
        chosen.append(best)
        if i<5:
            for k in methods:oof[k][te]=preds[k]
        else:future=preds
        np.savez(D/'progress.npz',**oof)
    np.savez(D/'oof.npz',**oof)
    np.savez(D/'future.npz',**future)
    (D/'steps.json').write_text(json.dumps(chosen))
if __name__=='__main__':run()
