"""Frozen encoder study. No historical labels. Run in keeper12088 with rank_solver.py."""
from pathlib import Path
import numpy as np, torch, time,math
from torch import nn
from torch.nn import functional as F
from rank_solver import minimize
torch.set_num_threads(3)
torch.manual_seed(994)
R=Path('spatial')
R.mkdir(exist_ok=True)
ballot=np.load('ballot.npz')
f,y,ids,family=[ballot[k] for k in ('fold','y','ids','fam')]
def save(path,**values):
    tmp=path.with_suffix('.partial.npz')
    np.savez(tmp,**values);tmp.replace(path)
def frozen():
    if (R/'global.pt').exists():return
    rows=[]
    for j in range(48):
        path=Path(f'patches/{j:03}.pt')
        while not path.exists():time.sleep(3)
        raw=torch.load(path,weights_only=True,map_location='cpu')
        np.testing.assert_array_equal(raw['ids'].numpy(),ids[256*j:256*(j+1)])
        old=np.load(f'{j:03}.npz')
        parts=[]
        for name,n in [('tips',32),('sig',14)]:
            grid=raw[name].cuda().float().transpose(1,2).reshape(-1,768,n,n)
            feats=[torch.from_numpy(old[name]),*raw[name+'mid'].unbind(1)]
            for g in (2,4):
                cells=F.adaptive_avg_pool2d(grid,g).flatten(2)
                # Preserve composition as signed local deviations from the global feature.
                residual=(cells-grid.mean((2,3))[:,:,None]).flatten(1)
                feats.append(F.normalize(residual,dim=1,eps=.01).cpu())
            parts.append(feats)
        rows.append([torch.cat(t,dim=1)/math.sqrt(2) for t in zip(*parts)])
    result=[torch.cat(t) for t in zip(*rows)]
    torch.save(result,R/'temp');(R/'temp').replace(R/'global.pt')

def linear(tag,x):
    path=R/(tag+'.npz')
    if path.exists():return
    scores=np.zeros((4,len(f)))
    weights=[]
    for j in [1,2,3,4,0]:
        tr=np.flatnonzero((f!=0)&(f!=j));te=np.flatnonzero(f==j)
        assert not set(family[tr])&set(family[te])
        a=x[tr].cuda().double()
        c=a.mean(0);a-=c
        target=torch.from_numpy(y[tr]).cuda()
        def objective(u):
            w=torch.from_numpy(u).cuda()
            s=a@w[:-1]+.1*w[-1]
            err=s.sigmoid()-target
            loss=F.binary_cross_entropy_with_logits(s,target,reduction='sum')+.5*reg*(w[:-1]@w[:-1])
            grad=torch.cat((a.T@err+reg*w[:-1],(.1*err.sum()).view(1)))
            return loss.item(),grad.cpu().numpy()
        u=np.zeros(a.shape[1]+1)
        for i,reg in enumerate([.8,.2,.05,.0125]):
            u=minimize(objective,u)
            w=torch.from_numpy(u[:-1]).cuda()
            b=.1*u[-1]-c@w
            scores[i,te]=(x[te].cuda().double()@w+b).cpu().numpy()
            if j==0:weights.append(np.r_[u[:-1],b.item()])
        del a
    save(path,s=scores,weights=weights,regs=[.8,.2,.05,.0125])
    print('fit',tag,time.ctime(),flush=True)
def fit():
    frozen()
    v=torch.load(R/'global.pt',weights_only=True)
    for i,layer in enumerate([4,8,10,11],1):
        linear(f'layer{layer}',v[i])
        linear(f'plus{layer}',torch.cat([v[0],v[i]],1)/math.sqrt(2))
    linear('layers',torch.cat(v[:5],1)/math.sqrt(5))
    for factor in (.25,1.):
        for k in (1,2):
            linear(f'grid{k}_{factor}',torch.cat([v[0]]+[a*factor/math.sqrt(k) for a in v[5:5+k]],1)/math.sqrt(1+factor**2))
if __name__=='__main__':fit()
