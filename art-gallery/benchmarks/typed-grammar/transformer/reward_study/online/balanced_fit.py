"""Paired natural and 50/50 fits on the frozen head benchmark split."""
import math,time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from rank_solver import minimize

torch.set_num_threads(2)
torch.cuda.set_per_process_memory_fraction(.35)
torch.set_float32_matmul_precision('highest')
def tensor(x):return torch.as_tensor(x,device='cuda',dtype=torch.float32)
d=Path('fits')
d.mkdir(exist_ok=True)
folders=list(map(Path,['grammar_bench','grammar_active','grammar_active2','grammar_active3']))
labs=[np.load(f/('split.npz' if i==0 else 'labels.npz')) for i,f in enumerate(folders)]
labels=np.concatenate([a['y'] for a in labs])
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
results=np.load('grammar_active3/results.npz')
te=results['target']
assert len(tr)==21725 and labels[tr].sum()==2513 and len(te)==5363 and not np.intersect1d(tr,te).size
fam=np.concatenate([labs[3]['oldfam']]+[z['fam'] for z in labs[1:]])[tr]
valid=np.isin(fam,np.random.default_rng(349).permutation(np.unique(fam))[:len(np.unique(fam))//6])
base=np.load('grammar_active3/combo_moe10-0.npz')
center=tensor(base['center'])
basis=tensor(base['basis'])
y=tensor(labels[tr])
def read_features():
    xs=[];ds=[]
    for folder,lab in zip(folders,labs):
        for i in range(0,len(lab['ids']),256):
            path=folder/f'{i//256:03}.npz'
            while not path.exists():time.sleep(3)
            with np.load(path) as b:
                np.testing.assert_array_equal(b['ids'],lab['ids'][i:i+256])
                xs.append(b['x']);ds.append(b['di'])
    return tensor(np.concatenate(xs))-center,F.normalize(tensor(np.concatenate(ds)),dim=1)

# Reuse the exact prior architectures without executing its original experiment.
src=Path('head_bench_fit.py').read_text()
exec(src[src.index('def augment'):src.index('# Full-batch training')])
x,di=read_features()
di=(di-di[tr].mean(0))/math.sqrt(2)
with torch.no_grad():
    check=torch.stack([Expert(i)(x[te]) for i in range(3)]).mean(0).cpu().numpy()
    print('Max reference error',np.max(abs(check-results['New MoE'])))
    np.testing.assert_allclose(check,results['New MoE'],atol=.0003)
    assert x[tr].mean(0).abs().max()<1e-6

def batch(t,seed,balanced):
    if not balanced:return slice(None),0.
    pos,neg=[torch.where(t==v)[0] for v in [1,0]]
    g=torch.Generator().manual_seed(12000+seed)
    q,r=divmod(len(neg),len(pos))
    idx=torch.cat([neg,pos.repeat(q),pos[torch.randperm(len(pos),generator=g)[:r]]])
    assert len(idx)==2*len(neg) and t[idx].sum().item()==len(neg)
    return idx,math.log(len(pos)/len(neg))

def train(name,h,seed,balanced,epochs=None):
 torch.manual_seed(800+seed)
 if name in ('spectral','control'):
    # Use identical initialization for the spectral and weight-regularized control fits.
    model=Expert(seed).cuda()
    with torch.no_grad():
        model.w.zero_();model.w[-1]=-21;model.a.normal_(0,.4);model.a[1].zero_()
    opt=torch.optim.Adam([dict(params=[model.w],lr=.075),dict(params=[model.a],lr=.08)])
 elif name in ['tips','siglip','dino']:
    model=nn.Sequential(nn.Linear(h.shape[1],1),nn.Flatten(0)).cuda()
    model[0].bias.data.fill_(-2.1)
    opt=torch.optim.Adam(model.parameters(),lr=.08)
 else:
    model=Projection(name).cuda()
    opt=torch.optim.AdamW([dict(params=model.layer.parameters(),lr=.00035),dict(params=model.out.parameters(),lr=.012)]+([dict(params=[model.knots],lr=.025)] if name=='spline' else []),weight_decay=.02)
 mask=torch.as_tensor(~valid,device='cuda') if epochs is None else slice(None)
 xx=h[mask];yy=y[mask];best=float('inf');step=0
 idx,shift=batch(yy,seed,balanced);target=yy[idx]
 limit=2500 if name in ('tips','siglip','dino') else 500
 for it in range(1,(epochs or limit)+1):
    opt.zero_grad()
    logits=model(xx)[idx]
    loss=F.binary_cross_entropy_with_logits(logits,target)
    if name in ('spectral','control'):
        loss=loss+(.001*logits.square().mean() if name=='spectral' else .025*model.w[:-1].square().sum()/len(yy))+(.005*model.a[0].square().sum()+.5*model.a[1].square().sum())/len(yy)
    elif name in ['tips','siglip','dino']:loss=loss+.025*model[0].weight.square().sum()/len(yy)
    loss.backward();opt.step()
    if epochs is None and (it<=10 or it%5==0):
        with torch.no_grad():val=F.binary_cross_entropy_with_logits(model(h[~mask])+shift,y[~mask]).item()
        if val<best:best,step=val,it
        if it-step>=65:break
 if epochs is None:return step,best
 return model.eval()

def production(balanced):
    # Fixed repeated rows keep L-BFGS deterministic throughout each line search.
    h=x[tr].double();t=y.double()
    z=augment(h@basis.double())*.15
    design=augment(h,.1)
    htest=x[te].double()
    ztest=augment(htest@basis.double())*.15
    price=h.new_tensor([.01,1.])[:,None,None]
    lines=[];experts=[]
    for seed in range(3):
        idx,_=batch(t,seed,balanced)
        target=t[idx]
        def score(u,h,z):
            s=h@u[:7681]
            if len(u)>7681:
                a,b=u[7681:].reshape(2,17,4)
                s=s+((z@a).softmax(1)*(z@b)).sum(1)
            return s
        def fg(v):
            u=torch.from_numpy(v).cuda().requires_grad_()
            s=score(u,design,z)[idx]
            loss=len(t)*F.binary_cross_entropy_with_logits(s,target)+.025*u[:7680].square().sum()
            if len(u)>7681:loss=loss+.5*(price*u[7681:].view(2,17,4).square()).sum()
            loss.backward()
            return loss.item(),u.grad.cpu().numpy()
        w=minimize(fg,np.zeros(7681))
        a=np.random.default_rng((123,456,789)[seed]).normal(0,.4,(2,17,4));a[1]=0
        u=minimize(fg,np.r_[w,a.ravel()],max_iter=4000)
        for v,k,arr in [(w,'linear',lines),(u,'base',experts)]:
            np.save(d/f'{k}-{balanced}-{seed}.npy',v)
            arr.append(score(torch.from_numpy(v).cuda(),augment(htest,.1),ztest).cpu().numpy())
    return dict(linear=lines,base=experts)

def save(name,balanced,s,**kw):
    shift=math.log(2513/19212) if balanced else 0.
    np.savez(d/'tmp.npz',s=np.mean(s,axis=0),seeds=s,shift=shift,te=te,valid=tr[valid],**kw)
    (d/'tmp.npz').replace(d/f'{name}-{balanced}.npz')
    print(time.ctime(),name,balanced,kw)

for b in [False,True]:
    for name in ['control','spectral','tanh','gaussian','spline','tips','siglip','dino']:
        if (d/f'{name}-{b}.npz').exists():continue
        h=x
        if name=='dino':h=di
        if name in ('tips','siglip'):h=x.view(len(x),5,2,768)[:,:,int(name=='siglip')].flatten(1).contiguous()
        trh=h[tr];test=h[te]
        step,val=train(name,trh,0,b)
        assert step>0
        scores=[]
        for seed in range(1 if name in ('tips','siglip','dino') else 3):
            model=train(name,trh,seed,b,step)
            torch.save(model.state_dict(),d/f'{name}-{b}-{seed}.pt')
            with torch.no_grad():scores.append(model(test).cpu().numpy())
        save(name,b,scores,step=step,val=val)
for b in [False,True]:
    if not (d/f'base-{b}.npz').exists():
        for name,s in production(b).items():save(name,b,s)
print('complete')
