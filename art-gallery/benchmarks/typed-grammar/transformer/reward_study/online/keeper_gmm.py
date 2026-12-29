"""Supervised offline experiment in keeper12088. Select on inner graph-family split only."""
from pathlib import Path
exec(Path('head_bench_fit.py').read_text().split('with torch.no_grad():\n pred=torch.stack')[0])
cache=Path('keeper-gmm');cache.mkdir(exist_ok=True)
def write(p,**kw):
 tmp=p.with_suffix('.tmp.npz');np.savez(tmp,**kw);tmp.replace(p)
def project(h,t,dim):
 torch.manual_seed(617)
 c=h.mean(0)
 _,_,v=torch.pca_lowrank(h-c,q=dim+32,center=False,niter=5)
 v=v[:,:dim]
 v=v/((h-c)@v).std(0).clamp_min(1.e-6)
 return (t-c)@v
def mixture(X,T,k,mode):
 # Diagonal or shrink each component covariance toward unit (whitened) variance.
 n,p=X.shape
 torch.manual_seed(521+k)
 centers=X[torch.randperm(n,device='cuda')[:k]]
 for _ in range(6):
    nearest=torch.cdist(X,centers).argmin(1)
    r=F.one_hot(nearest,k).float()
    centers=r.T@X/r.sum(0).clamp_min(1)[:,None]
 eye=torch.eye(p,device='cuda')
 for it in range(1 if k==1 else 32):
    mass=r.sum(0).clamp_min(.001)
    w=r.T/mass[:,None]
    mu=w@X
    if mode=='diag':
        var=(w@X.square()-mu.square()).clamp_min(0)*.95+.05
        def logits(Z):
            return (mass/n).log()-.5*(Z.square()@(1/var).T-2*Z@(mu/var).T+(mu.square()/var+var.log()).sum(1))
    else:
        raw=torch.bmm((w[:,:,None]*X).transpose(1,2),X.expand(k,-1,-1))-mu[:,:,None]*mu[:,None,:]
        if mode=='tied':
            raw=(raw*mass[:,None,None]).sum(0,keepdim=True)/n
            shrink=.1
        else:shrink=.35
        L=torch.linalg.cholesky((1-shrink)*raw+shrink*eye)
        inv=torch.cholesky_inverse(L)
        def logits(Z):
            z=Z[None,:,:]-mu[:,None,:]
            return (mass/n).log()-L.diagonal(dim1=-2,dim2=-1).log().sum(1)-.5*((z@inv)*z).sum(-1).T
    if it%4==3 or k==1:
        loss=logits(X).logsumexp(1).mean().item()
        if it>3 and abs(loss-last)<1e-4:break
        last=loss
    r=logits(X).softmax(1)
 return logits(T).logsumexp(1)
def ap(y,s):
 a=y[np.argsort(-s)]
 return float(((a.cumsum()/np.arange(1,len(a)+1))*a).sum()/a.sum())
def run(space,refit):
 h,t=features(space)
 if space=='dino':
    a=wait('dino')['x']
    h=tensor(a[tr]);t=tensor(np.concatenate([a[te],epoch['di'],legacy['di'],blind['di']]))
 else:
    mu=center if space=='joint' else center.reshape(5,2,768)[:,int(space=='siglip')].flatten()
    h=h+mu;t=t+mu
 h=F.normalize(h,dim=1)
 if refit:H,Y,T=h,y,F.normalize(t,dim=1)
 else:H,Y,T=h[~valid],y[~valid],h[valid]
 vals={}
 if refit:choices=json.loads((cache/'selected.json').read_text())[space]
 for typ in ['positive','pooled']:
    Z=project(H[Y==1] if typ=='positive' else H,torch.cat([H,T]),128)
    for dim in (16,32,64,128):
        X=Z[:len(Y),:dim].contiguous();testX=Z[len(Y):,:dim].contiguous()
        for k in [1,4,16]:
            for mode in ('diag','tied','full'):
                tag=f'{typ}-{dim}-{k}-{mode}'
                if refit and tag not in choices.values():continue
                a=mixture(X[Y==1],testX,k,mode)
                b=mixture(X[Y==0],testX,k,mode)
                for label,v in [('density',a),('ratio',a-b)]:
                    if label=='density' and typ=='pooled':continue
                    key=label+'-'+tag
                    assert torch.isfinite(v).all()
                    if not refit:vals[key]=ap(labels[tr][valid],v.cpu().numpy())
                    else:
                        for target,choice in choices.items():
                            if choice==tag and target.startswith(label):vals[target]=v.cpu().numpy()
        print(space,refit,typ,dim,time.ctime())
 if refit:assert set(vals)==set(choices)
 return vals
spaces=['joint','dino','tips','siglip']
selected={};scores={}
for space in spaces:
 p=cache/(space+'.json')
 if not p.exists():
    tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(run(space,False)));tmp.replace(p)
 table=json.loads(p.read_text())
 scores[space]=table
 selected[space]={}
 for kind in ['density','ratio-positive','ratio-pooled']:
    key=max([name for name in table if name.startswith(kind)],key=table.get)
    selected[space][kind]=key.split('-',1)[1]
    print('selected',space,kind,key,table[key])
(cache/'selected.json').write_text(json.dumps(selected))
for space in spaces:
 p=cache/(space+'.npz')
 if not p.exists():write(p,**run(space,True))
print('complete')
