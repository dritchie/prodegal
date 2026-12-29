"""Offline finite-bank MMD under KL budgets. Run in keeper12088 with watch.py."""
from pathlib import Path
exec(Path('head_bench_fit.py').read_text().split('with torch.no_grad():\n pred=torch.stack')[0])
import sys
raw_reward='--raw' in sys.argv
hybrid='--hybrid' in sys.argv or raw_reward
out=Path('keeper-raw' if raw_reward else 'keeper-hybrid' if hybrid else 'keeper-mmd');out.mkdir(exist_ok=True)
def savepart(name,**kw):
 tmp=out/'tmp.npz';np.savez_compressed(tmp,**kw);tmp.replace(out/(name+'.npz'))
def space(k):
 h,t=features(k)
 if k=='dino':
    a=wait('dino')['x']
    return F.normalize(tensor(np.concatenate([a[tr],a[te],epoch['di'],legacy['di'],blind['di']])),dim=1)
 mu=center.reshape(5,2,768)[:,int(k=='siglip')].flatten()
 return F.normalize(torch.cat([h,t])+mu,dim=1)
n=len(tr)
orig=tr<12088
pos=labels[tr].astype(bool)
def cluster(a):
 # Fixed partition learned on random training candidates without labels
 b=a[:n][orig];m=b.mean(0)
 z=F.normalize(a-m,dim=1);b=z[:n][orig]
 r=np.random.default_rng(11)
 c=b[r.choice(len(b),32,replace=False)]
 for _ in range(24):
    ix=(b@c.T).argmax(1)
    c=F.normalize(F.one_hot(ix,32).float().T@b,dim=1)
 return (z@c.T).argmax(1).cpu().numpy()
spaces=['tips','siglip','dino']
cs={k:cluster(space(k)) for k in spaces}
g=cs['dino'][:n];count=lambda keep:np.bincount(g[keep],minlength=32)
rng=np.random.default_rng(31)
weights=[];tags=[]
def targets(mask,key):
 a=count(mask);b=count(mask&pos)
 for i,w in enumerate([np.ones(32),(a+20.)**-.5,1/(a+20.),1/np.maximum(10,b)]):
    v=(mask*w[g])[pos];weights.append(v/v.sum());tags.append([key,i])
targets(tr>=0,'all');targets(orig,'random')
# Stratified removal leaves the keeper fraction nearly unchanged
for j in np.argsort(-count(orig))[:5]:
 for seed in range(3):
    u=rng.random(n)
    for drop in [50,75,90]:
        mask=orig.copy()
        for p in [False,True]:
            a=np.flatnonzero(orig&(g==j)&(pos==p))
            mask[a[np.argsort(u[a])[:round(len(a)*drop/100)]]]=False
        targets(mask,f'{j}-{seed}-{drop}')
W=tensor(np.stack(weights).T)
ep=len(epoch['di']);end=len(te)+ep
pools={'random':np.flatnonzero(te<12088),'active':np.flatnonzero(te>=12088),'epoch':np.arange(len(te),end),'blind':np.arange(end,end+3000)}
parts=[np.load(f'pilot250/initial/eval{j}/features.npz') for j in range(4)]
pools['shared']=np.arange(end-sum(len(a['q']) for a in parts),end)
raw={k:np.concatenate([np.load(f'kernel-replay-v1/0-{j}.npz')[k] for j in range(4)]) for k in ['early','graph']}
savepart('meta',**cs,tr=tr,te=te,tags=tags,**pools,**raw,live=np.concatenate([a['x'] for a in parts]),q=np.concatenate([a['q'] for a in parts]),center=np.load(next(Path('dino').glob('*/training-center.npy'))))
def solve(K,B):
 # Frank-Wolfe over KL(q||uniform)<=budget. Exact line search.
 size=len(K);B=B.repeat(1,3)
 budget=tensor([.1,.5,1.5]).repeat_interleave(B.shape[1]//3)
 q=torch.full_like(B,1/size)
 v=K@q
 for step in range(120):
    grad=B-v
    z=(grad-grad.mean(0))/grad.std(0).clamp_min(1e-10)
    lo=torch.zeros_like(budget);hi=lo+64
    for _ in range(19):
        a=(lo+hi)*.5
        p=(z*a).softmax(0)
        kl=(p*(p.clamp_min(1e-32)*size).log()).sum(0)
        lo=torch.where(kl<budget,a,lo);hi=torch.where(kl<budget,hi,a)
    delta=p-q;gap=(delta*grad).sum(0)
    dv=K@delta
    eta=(gap/(delta*dv).sum(0).clamp_min(1e-12)).clamp(0,1)
    q+=eta*delta;v+=eta*dv
 assert torch.isfinite(q).all()
 return q.T.reshape(3,-1,size).cpu().numpy(),gap.cpu().numpy()
if hybrid:
 strength=tensor([.25,.5,1,2,4,8,16,32,64,128,256])
 prob=tensor(wait('final-base')['s']).sigmoid()
 reward=.4*math.log(3.5)*torch.expm1(-prob/.125)/math.expm1(-2.)
 if raw_reward:
    ref=pools['epoch']
    factor=reward[ref].std()/prob[ref].std()
    print('raw multiplier',factor.item())
    reward=prob*factor
if hybrid and (out/'arm.npy').exists():
 arm=np.load(out/'arm.npy')
 for label in np.unique(arm):
    pools[str(label)]=pools['blind'][arm==label]
for name,ix in pools.items():
 if (out/(name+'.npz')).exists() and (not hybrid or np.load(out/(name+'.npz'))['mix'].shape[1]==12):continue
 data={};Ks=[];Bs=[]
 for k in spaces+['mix']:
    if k!='mix':
        a=space(k);z=a[n+ix]
        scale=(1-(a[:n][orig][:4000:2]*a[:n][orig][1:4000:2]).sum(1)).median()
        def kernel(t):
            d=(1-z@t.T).clamp_min(0)/scale
            return sum(torch.exp(-s*d) for s in [.5,2,8])/3
        K=kernel(z);B=kernel(a[:n][pos])@W
        Ks.append(K);Bs.append(B)
    else:K=sum(Ks)/3;B=sum(Bs)/3
    if hybrid:
        # Adding r/(2 lambda) to the target kernel mean adds E[r] to -lambda MMD².
        data['strength']=strength.cpu().numpy()
        data['prob']=prob[ix].cpu().numpy()
        boost=B[:,2:3]+reward[ix,None]/(2*strength)
        data[k],data[k+'gap']=solve(K,torch.cat([boost,B[:,2:3]],1))
    else:
        data[k],data[k+'gap']=solve(K,B if name=='random' else B[:,:8])
    print(name,k,data[k+'gap'].max(),flush=True)
 savepart(name,**data)
print('complete')
