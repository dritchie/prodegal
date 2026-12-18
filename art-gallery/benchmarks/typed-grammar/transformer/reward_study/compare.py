from dataset import *
from panel import correct,majority,weighted,choice,rank,conf,actions,panel
from collections import Counter
import itertools
art=np.load(work/'art.npz')
raw=art['scores'].astype(float)
feature=art['features'].astype(float)
cache=np.load(Path(os.environ['POOL'])/'features.npz')
lookup={k:j for j,k in enumerate(cache['ids'])}
pos=[lookup[k.split('/')[1]] for k in keys]
sig=cache['x'][pos].astype(float)
style=cache['p'][pos].argmax(1)
assert np.max(abs(raw-cache['scores'][pos]))<.001
def rejected(split):
    return [r for r in ind if r['split']==split and r['reason']=='reject']
def fitlinear(x,edges,offset=0,weights=None,*,save=None):
    a,b=edges.T
    z=x[a]-x[b]
    prior=np.broadcast_to(offset,len(x))
    diff=prior[a]-prior[b]
    w=np.zeros(x.shape[1])
    wt=np.ones(len(a)) if weights is None else weights
    # Same regularized pairwise objective as the pilot. Bound the step for larger features.
    rate=min(.2,1.5/(1+.25*np.linalg.norm((z.T*wt)@z,ord=np.inf)))
    for i in range(max(100,int(12/rate))):
        w-=rate*(w-z.T@(wt/(1+np.exp(diff+z@w))))
    if save is not None: save["linear"]=w
    return prior+x@w
def nonlinear(x,edges,*,save=None,steps=60):
    a,b=edges.T
    rows,rev=np.unique(edges,return_inverse=True)
    rev=rev.reshape(edges.shape)
    h=x[rows]
    rng=np.random.default_rng(7)
    W=rng.normal(size=(x.shape[1],32))*.6
    v=rng.normal(size=32)*.15
    bias=np.zeros(32)
    params=[W,bias,v]
    m=[np.zeros_like(t) for t in params]
    u=[t.copy() for t in m]
    for t in range(1,steps+1):
        act=np.tanh(h@W+bias)
        out=act@v
        left,right=rev.T
        grad=-1/(1+np.exp(out[left]-out[right]))/len(edges)
        dy=np.bincount(left,grad,len(h))-np.bincount(right,grad,len(h))
        dz=dy[:,None]*v*(1-act**2)
        for j,g in enumerate((h.T@dz,dz.sum(0),act.T@dy)):
            m[j]=.9*m[j]+.1*g
            u[j]=.999*u[j]+.001*g*g
            params[j]-=.005*(m[j]/(1-.9**t)/(np.sqrt(u[j]/(1-.999**t))+1e-8)+.01*params[j])
    if save is not None: save.update(W=W,bias=bias,v=v)
    return np.tanh(x@W+bias)@v
def fit(i):
    rows=fits[i]
    ix=np.array(indices(rows)).ravel()
    edges=np.array(pairidx(rows))
    def standard(h):
        return (h-h[ix].mean(0))/np.linalg.norm(h[ix]-h[ix].mean(0),axis=1).mean()
    prior=(raw-raw[ix].mean())/raw[ix].std()
    # Auxiliary weak preferences: each training winner over the average
    # rejected artwork in its own style. Give each winner one extra comparison.
    bad=np.array(indices(rejected('train'))).ravel()
    extra=[];centroids=[]
    for r in rows:
        j=keys.index(r['best'])
        same=bad[style[bad]==style[j]]
        if len(same):
            extra.append([j,len(sig)+len(centroids)])
            centroids.append(sig[same].mean(0))
    augmented=fitlinear(np.vstack([sig,centroids]),np.vstack([edges,extra]))[:len(sig)]
    return {'ArtiCLIP':raw,'ArtiCLIP + linear correction':fitlinear(standard(feature),edges,prior),
            'SigLIP linear':fitlinear(sig,edges),'SigLIP nonlinear':nonlinear(standard(sig),edges),
            'ArtiCLIP LoRA':art[f'pred{i}'],'SigLIP linear + rejections':augmented}
def metrics(rows,v):
    a,b=np.array(pairidx(rows)).T
    values=(v[a]>v[b]).reshape(-1,5)
    scores=v[indices(rows)]
    return np.stack([values.mean(1),values[:,2],v[a[::5]]==scores.max(1),v[b[2::5]]==scores.min(1)],1)
def auc(v):
    a=v[indices(rejected('test'))].mean(1)
    b=v[indices(test)].mean(1)
    return (b[:,None]>a).mean()
if __name__=='__main__':
    print('train/test/rejects',len(train),len(test),len(rejected('train')),len(rejected('test')))
    full=fit(0)
    cv={name:np.zeros(len(keys)) for name in full}
    for i,f in enumerate(folds,1):
        ix=indices(f)
        for name,v in fit(i).items():cv[name][ix]=v[ix]
    results={}
    for name,v in full.items():
        results[name]=[metrics(train,cv[name]).mean(0).tolist(),metrics(test,v).mean(0).tolist(),auc(v)]
        print(name,*[np.round(x,3) for x in results[name]])
    print('judges')
    for v in [panel(np.eye(3,dtype=int)[j,:,None]*np.ones_like(conf)) for j in range(3)]+[majority,weighted]:
        print(correct(v).mean(),correct(v)[:,2].mean())
    indrank=[r for r in blind if not r['reason']]
    for mode in ['similar','reject',None]:
        print(mode,Counter(choice[j] for j,r in enumerate(blind) if r['reason']==mode))
    print('voted on',correct(majority)[[choice[j]==None for j,r in enumerate(blind) if not r['reason']]].mean())
    print('unanimous')
    decisions=np.stack([correct(panel(np.eye(3,dtype=int)[j,:,None]*np.ones_like(conf))) for j in range(3)])
    print((decisions.sum(0)==3).sum(),(decisions.sum(0)==0).sum())
    print('sig transfer')
    for v in [2,3]:
        fitrows=[r for r in train if r['version']==v]
        target=[r for r in train+test if r['version']!=v]
        print(v,metrics(target,fitlinear(sig,np.array(pairidx(fitrows)))).mean(0))
    (work/'summary.json').write_text(json.dumps(results))
    np.savez(work/'scores.npz',**full)
