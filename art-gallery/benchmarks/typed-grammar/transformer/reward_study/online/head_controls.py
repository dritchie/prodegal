"""Linear controls and a two-head ODIN-inspired ablation, with matching outer folds."""
from headstudy import *

def dual(tr,te,lam,proxy,check=False,return_weight=False):
    ids=np.unique(G[tr]);x=X[ids].reshape(-1,4,768)
    x=(x-x.mean(1,keepdims=True)).reshape(-1,768)
    c=proxy[ids].reshape(-1,4)
    c=(c-c.mean(1,keepdims=True)).ravel()
    c/=np.linalg.norm(c)
    a,b=A[tr].ravel(),B[tr].ravel()
    z=X[a]-X[b]
    y=Y[tr].ravel()
    wt=W[tr].ravel()/W[tr].sum()
    # Correlation with within-set differences. Smooth squared penalties for stability.
    def objective(u):
        v=x@u
        norms=np.sqrt((v*v).sum(0)+1e-10)
        corr=c@v/norms
        dc=(c[:,None]-v*(corr/norms))/norms
        scale=np.sqrt((u*u).sum(0)+1e-10)
        unit=u/scale
        cos=unit[:,0]@unit[:,1]
        dcos=(unit[:,::-1]-cos*unit)/scale
        m=z@u.sum(1)
        penalty=corr[0]**2-corr[1]+cos**2
        value=wt@(np.logaddexp(0,m)-y*m)+.5*(u*u).sum()/W[tr].sum()+lam*penalty
        grad=z.T@(wt*(np.exp(-np.logaddexp(0,-m))-y))
        return value,grad[:,None]+u/W[tr].sum()+lam*(x.T@(dc*[2*corr[0],-1])+2*cos*dcos)
    u=np.random.default_rng(823).normal(size=(768,2))*.03
    if check:
        v=np.random.default_rng(992).normal(size=u.shape)
        diff=(objective(u+1e-6*v)[0]-objective(u-1e-6*v)[0])/2e-6
        np.testing.assert_allclose(diff,(objective(u)[1]*v).sum(),atol=1e-6)
    avg=np.zeros_like(u);sq=np.zeros_like(u)
    for t in range(1,301):
        _,grad=objective(u)
        avg=.9*avg+.1*grad;sq=.999*sq+.001*grad**2
        u-=.025*(1-t/310)*np.sqrt(1-.999**t)/(1-.9**t)*avg/(np.sqrt(sq)+1e-8)
    if return_weight:return u[:,0]
    return (X[A[te]]-X[B[te]])@u[:,0]

def controls():
    scores={k:np.zeros_like(Y) for k in ['Tuned','Calibrated','DualSpread','DualArea']}
    for i,(tr,te) in enumerate([*split(Q,5,909),(Q[:108],Q[108:])]):
        def margins(u,v,l):
            w=fit_tiers(X,G[u],Y[u],W[u],l2=l)
            return (X[A[v]]-X[B[v]])@w
        levels=[.0625,.125,.25,.5,1.,2.,4.]
        scales=np.arange(.5,3.01,.125)
        costs=np.zeros(len(levels));cal=np.zeros(len(scales))
        for u,v in split(tr,3,1000+i):
            for j,l in enumerate(levels):
                m=margins(u,v,l)
                costs[j]+=loss(m,v).sum()
                if l==1:cal+=loss(scales[:,None,None]*m,v).sum(1)
        reg=levels[costs.argmin()]
        scale=scales[cal.argmin()]
        results={'Tuned':margins(tr,te,reg),'Calibrated':scale*margins(tr,te,1.)}
        for name,proxy in [('DualSpread',Z['spread']),('DualArea',Z['area'])]:
            results[name]=dual(tr,te,.1,proxy,check=i==0)
        if i<5:
            for key,m in results.items():scores[key][te]=m
        else:np.savez(D/'future_controls.npz',**results)
        print(i,reg,scale,{k:float(loss(m,te).mean().round(4)) for k,m in results.items()},flush=True)
    np.savez(D/'controls.npz',**scores)
if __name__=='__main__':controls()
