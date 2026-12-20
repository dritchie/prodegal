"""Reward diagnostics only. Run in reward_study. Matched splits across heads."""
from pathlib import Path
import json,sys,time
import numpy as np
D=Path('online/headstudy1250')
h=np.load('online/fresh1500/prior.npz')
X,G,Y,W=[h[k] for k in ('x','groups','targets','weights')]
A,B=G.transpose(2,0,1)
read=lambda p:json.loads(p.read_text())
family=np.arange(320)
q=[]
for step,start in [(750,200),(1000,250),(1250,300)]:
    d=Path(f'online/keeper{step}')
    anchors=read(d/'anchors.json')
    for j,g in enumerate(read(d/'plan.json')):
        a=anchors[g[0]['anchor']]
        if a.get('challenge'):
            family[start+j]=a['trainingGroup']
            k=next(i for i,r in enumerate(g) if r['kind']=='keeper')
            for i,r in enumerate(g):
                if r['kind']=='high':
                    q.append((start+j,4*(start+j)+k,4*(start+j)+i))
            assert all(family[t]==a['trainingGroup'] for t in a['excluded'])
        else:
            offset=40*(a['step']//250) if step==750 else start-40
            family[start+j]=offset+a['group']-1
which=A[:,0]//4
roots=family[which]
challenge=np.unique([g for g,k,i in q])
ordinary=~np.isin(which,np.r_[200:210,250:260,300:320])
assert len(challenge)==10 and len(set(family[challenge]))==10
fold=np.random.default_rng(750).permutation(320)%10
fold=fold[roots]
n=len(X)
masks=[np.ones(len(G),bool)]+[fold!=i for i in range(10)]+[roots!=family[g] for g in challenge]
def linear(x,m,reg,init):
    # Limited-memory BFGS for the same weighted BT objective as tiers.py.
    z=(x[A[m]]-x[B[m]]).reshape(-1,x.shape[1])
    y=Y[m].ravel();w=W[m].ravel()
    def fg(u):
        t=z@u
        return w@(np.logaddexp(0,t)-t*y)+reg/2*(u@u),z.T@(w*(np.exp(-np.logaddexp(0,-t))-y))+reg*u
    u=init
    f,g=fg(u)
    hist=[]
    for it in range(1200):
        if np.linalg.norm(g)<2e-6:return u
        p=g.copy();a=[]
        for s,b,r in reversed(hist):
            a.append(r*(s@p));p-=a[-1]*b
        if hist:p*=1/(r*(b@b)) if len(hist)==1 else (hist[-1][0]@hist[-1][1])/(hist[-1][1]@hist[-1][1])
        else:p*=.1
        for s,b,r in hist:p+=s*(a.pop()-r*(b@p))
        rate=1.
        while True:
            v=u-rate*p
            val,grad=fg(v)
            if val<=f-1e-4*rate*(p@g)+1e-12:break
            rate*=.5
            assert rate>1e-12
        s=v-u;b=grad-g
        if s@b>1e-14:hist=(hist+[(s,b,1/(s@b))])[-12:]
        u,f,g=v,val,grad
    raise RuntimeError(np.linalg.norm(g))

def linpath(x,regs):
    ans=[]
    for mask in masks:
        u=np.zeros(x.shape[1]);path=[]
        for reg in regs:
            u=linear(x,mask,reg,u)
            path.append(x@u)
        ans.append(path)
    return np.array(ans).transpose(1,0,2)

def evaluate(s):
    train=s[0,A]-s[0,B]
    cv=np.empty_like(train)
    for i in range(10):
        j=fold==i
        cv[j]=s[1+i,A[j]]-s[1+i,B[j]]
    def stats(pred,mask):
        y=Y[mask];w=W[mask];t=pred[mask]
        return [int((t[y==1]>0).sum()),int((y==1).sum()),float(np.average(np.logaddexp(0,t)-t*y,weights=w))]
    pairs=[]
    for g,k,i in q:
        ix,=np.flatnonzero(which==g)
        p,=np.flatnonzero(((A[ix]==k)&(B[ix]==i))|((A[ix]==i)&(B[ix]==k)))
        if Y[ix,p]==.5:continue
        assert A[ix,p]==k
        j=11+list(challenge).index(g)
        pairs.append([int(g-299),float(s[0,k]-s[0,i]),float(s[j,k]-s[j,i])])
    assert len(pairs)==19
    return dict(train=stats(train,slice(None)),cv=stats(cv,slice(None)),regular=stats(cv,ordinary),pairs=pairs)
def save(name,s):
    r=evaluate(s)
    (D/(name+'.json')).write_text(json.dumps(r,allow_nan=False))
    np.save(D/(name+'.npy'),s)
    print(name,r['regular'],(np.array(r['pairs'])[:,1:]>0).sum(0),flush=True)
if __name__=='__main__':
    regs=[.125,.025,.005,.001]
    if sys.argv[1]=='tips':
        out=linpath(X,regs)
        assert np.max(abs(out[0,0]-X@h['weight']))<.0001
        for reg,s in zip(regs,out):save('TIPS-'+str(reg),s)
    if sys.argv[1]=='alt':
        z=np.load(D/'features.npz')
        for enc in ['SigLIP2','DINOv2']:
            for j,label in enumerate(['pooled','mean']):
                x=z[enc][:,j].astype(float)
                x/=np.linalg.norm(x,axis=1,keepdims=True)
                for r,s in zip(regs[:3],linpath(x,regs[:3])):save(f'{enc}-{label}-{r}',s)
                if j==1:
                    for r,s in zip(regs[:2],linpath(np.hstack([X,x])/np.sqrt(2),regs[:2])):save(f'TIPS+{enc}-{r}',s)

def neural(x,mask,seed,kind,steps):
    rng=np.random.default_rng(seed)
    x=(x-x[np.unique(G[mask])].mean(0)).astype('f')
    a,b=A[mask].ravel(),B[mask].ravel()
    y=Y[mask].ravel();w=W[mask].ravel()/W[mask].sum()
    dim=32 if kind=='MLP' else 16
    params=[rng.normal(0,.18,(x.shape[1],dim)).astype('f'),np.zeros(dim,'f'),np.zeros(x.shape[1],'f')]
    if kind=='MLP':params.append(rng.normal(0,.18,dim).astype('f'))
    first=[np.zeros_like(p) for p in params]
    second=[p.copy() for p in first]
    path=[]
    for t in range(max(steps)+1):
        z=x@params[0]+params[1]
        if kind=='MLP':
            act=np.tanh(z)
            s=act@params[3]
            jac=(1-act*act)*params[3]
        else:
            l,r=np.split(z,2,axis=1)
            s=(l*r).sum(1)
            jac=np.concatenate([r,l],1)
        s+=x@params[2]
        if t in steps:path.append(s)
        if t==max(steps):break
        g=w*(np.exp(-np.logaddexp(0,s[b]-s[a]))-y)
        ds=(np.bincount(a,g,n)-np.bincount(b,g,n)).astype('f')
        dz=ds[:,None]*jac
        grads=[x.T@dz,dz.sum(0),x.T@ds]
        if kind=='MLP':grads.append(act.T@ds)
        for p,m,v,grad in zip(params,first,second,grads,strict=True):
            m*=.9;m+=.1*grad;v*=.999;v+=.001*grad**2
            p-=.012*np.sqrt(1-.999**(t+1))/(1-.9**(t+1))*m/(np.sqrt(v)+1e-8)
    return np.array(path)

if __name__=='__main__' and sys.argv[1]=='neural':
    steps=[10,25,50,100,200]
    for kind in ['MLP','Quadratic']:
        runs=[]
        for seed in [37,41,43]:
            runs.append(np.stack([neural(X,m,seed,kind,steps) for m in masks],1))
            print(kind,seed,flush=True)
        np.save(D/(kind+'-seeds.npy'),runs)
        for t,s in zip(steps,np.mean(runs,0)):save(kind+'-'+str(t),s)

if __name__=='__main__' and sys.argv[1]=='weight':
    original=W.copy()
    for mult in [0,3,10,30]:
        W[np.isin(which,challenge)]=mult*original[np.isin(which,challenge)]
        s=linpath(X,[.125])[0]
        W[:]=original
        save('Weight-'+str(mult),s)
