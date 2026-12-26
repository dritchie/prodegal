"""Fresh grammar votes only. Run from reward_study with OPENBLAS_NUM_THREADS=1."""
from pathlib import Path
import numpy as np
from rank_solver import solve,minimize
from concurrent.futures import ProcessPoolExecutor
D=Path(__file__).resolve().parent/'grammar_bench'
R=D.parent/'grammar_robust'
R.mkdir(exist_ok=True)
data=np.load(D/'split.npz')
y,f,fam,ids=[data[k] for k in ('y','fold','fam','ids')]
x=np.load(D/'x.npy',mmap_mode='r')
def sigmoid(s):return np.exp(-np.logaddexp(0,-s))
def groups(a,k):
    rng=np.random.default_rng(4821)
    centers=a[rng.choice(len(a),k,replace=False)]
    for _ in range(18):
        g=(a@centers.T).argmax(1)
        for j in range(k):
            if (g==j).any():
                v=a[g==j].mean(0);centers[j]=v/np.linalg.norm(v)
    return g,centers

def objective(s,t,mode):
    kind,scale,info=mode
    loss=np.logaddexp(0,s)-s*t
    grad=sigmoid(s)-t
    if kind=='pair':
        pos,neg=info
        d=s[neg]-s[pos,None]
        w=len(t)*scale/d.size
        v=loss.sum()+w*np.logaddexp(0,d).sum()
        err=w*sigmoid(d)
        grad[pos]-=err.sum(1)
        grad+=np.bincount(neg.ravel(),weights=err.ravel(),minlength=len(t))
        return v,grad
    if kind=='dro':
        # Smooth worst-group loss within each class. Shrink tiny groups
        # toward the class mean via five pseudo-observations.
        risk=(1-scale)*loss.sum()
        weights=np.full(len(t),1.-scale)
        for ix,g,count,temp in info:
            sums=np.bincount(g,weights=loss[ix],minlength=len(count))
            means=(sums+5*loss[ix].mean())/(count+5)
            q=means/temp
            m=q.max();e=np.exp(q-m)
            risk+=scale*len(ix)*temp*(m+np.log(e.mean()))
            a=e/e.sum()/(count+5)
            weights[ix]+=scale*(len(ix)*a[g]+5*a.sum())
        return risk,grad*weights
    return loss@info,grad*info

def fit(z,t,mode,reg):
    def fg(w):
        v,g=objective(z@w,t,mode)
        grad=z.T@g;grad[:-1]+=reg*w[:-1]
        return v+.5*reg*(w[:-1]@w[:-1]),grad
    return minimize(fg,np.zeros(z.shape[1]))

def job(j):
    tr=(f!=0)&(f!=j);te=f==j
    assert not set(fam[tr])&set(fam[te])
    a=x[tr];t=y[tr];b=x[te];c=a.mean(0)
    z=np.c_[a-c,np.full(len(a),.1)]
    pos=np.flatnonzero(t);neg=np.flatnonzero(1-t)
    nearest=neg[(a[pos]@a[neg].T).argsort(axis=1)[:,::-1][:,:100]]
    def train(name,mode,reg):
        file=R/f'{name}-{j}.npz'
        if file.exists():return
        w=fit(z,t,mode,reg)
        bias=.1*w[-1]-c@w[:-1]
        tmp=file.with_suffix('.tmp.npz')
        np.savez(tmp,w=w[:-1],bias=bias,s=b@w[:-1]+bias)
        tmp.replace(file)
        print(j,name,flush=True)
    train('linear',('fixed',0,np.ones(len(t))),.05)
    base=np.load(R/f'linear-{j}.npz')['s']
    np.testing.assert_allclose(base,np.load(D/f'Grammar-w1-{j}.npz')['scores'][2],atol=1e-5)
    # Every training example gets a prediction from a head trained without its family.
    held=np.zeros(len(a))
    for h in np.unique(f[tr]):
        keep=f[tr]!=h
        w=solve(z[keep],t[keep],np.ones(keep.sum()),np.r_[np.full(a.shape[1],.05),0])
        held[~keep]=z[~keep]@w
    for k in (8,24):
        g,centers=groups(a,k)
        np.savez(R/f'clusters{k}-{j}.npz',g=b@centers.T,counts=np.bincount(g))
        parts=[(ix,g[ix],np.bincount(g[ix],minlength=k),temp) for ix,temp in [(pos,.5),(neg,.04)]]
        for scale in (.2,.5):
            for reg in (.05,.2):train(f'dro_{k}_{scale}_{reg}',('dro',scale,parts),reg)
    for kind in ('positive','both'):
        for strength in (1,3):
            weights=np.ones(len(t))
            for ix in ([pos] if kind=='positive' else [pos,neg]):
                error=(1-2*t[ix])*held[ix]
                difficult=ix[error.argsort()[-round(.2*len(ix)):]]
                weights[difficult]+=strength
                weights[ix]/=weights[ix].mean()
            for reg in (.05,.2):train(f'{kind}_{strength+1}_{reg}',('fixed',0,weights),reg)
    for k in (5,25,100):
        for scale in (.025,.1,.3):
            for reg in (.05,.2):train(f'pair_{k}_{scale}_{reg}',('pair',scale,(pos,nearest[:,:k])),reg)
if __name__=='__main__':
    with ProcessPoolExecutor(4) as p:list(p.map(job,[1,2,3,4,0]))
