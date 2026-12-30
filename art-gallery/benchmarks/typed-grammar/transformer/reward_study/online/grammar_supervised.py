"""Balanced conditional likelihood training. Only the checkpoint evaluator renders images."""
import sys
sys.path.insert(0,'packages')
assert all(k in sys.argv for k in ('--continuous','--mmd','--supervised'))
from grammar_pilot import *
import os
from torch.nn.functional import softplus
cfg=json.loads(Path('pilot250/config.json').read_bytes())
lr=1.e-6
temperature=.02
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
cfg.update(arms={'reuse':[1,lr]},target=None,from_step=0,scale=1.,objective='class-balanced reference-relative logistic likelihood',temperature=temperature,
           target_sha256=digest(out/'target.npz'),dataset=digest(out/'dataset.npz'),seed=73195)
if (out/'config.json').exists():assert json.loads((out/'config.json').read_bytes())==cfg
save(out/'config.json',cfg)
a=dict(np.load(out/'dataset.npz'))
t,u,m,off,legal,y,w=[a[k] for k in ('t','u','m','offset','legal','y','w')]
assert len(legal[0])==len(data.vocab) and len(w)==len(y)==len(off)-1
assert np.all(legal[m[m>=0],t[m>=0]]) and np.all(t[m<0]==2)
assert np.isfinite(u).all() and u.min()>=0 and u.max()<=1
lengths=np.diff(off)
multi=legal.sum(1)>1
legal=torch.from_numpy(legal).cuda()
pools=[w*mask/(w*mask).sum() for mask in (y,~y)]
print('Training examples',len(y),y.sum(),'effective sizes',[1/(p@p) for p in pools])
ck=out/'latest.pt'
(out/'.backup-latest').touch()
opt=torch.optim.AdamW(net.parameters(),lr=lr,weight_decay=0.,fused=True)
step=0
history=[]
if ck.exists():
    state=torch.load(ck,map_location='cpu',weights_only=True)
    step=state['step'];history=state['history']
    net.load_state_dict(state['model']);opt.load_state_dict(state['optimizer'])
    assert len(history)==step
    del state
def batch(idx):
    l=lengths[idx];pos=np.arange(l.max())[None,:]
    loc=np.where(pos<l[:,None],off[idx,None]+pos,0)
    choice=m[loc]
    r,c=np.where((pos<l[:,None])&((choice<0)|multi[choice]))
    sel=choice[r,c]
    def pad(v,bos):
        z=np.empty((len(idx),loc.shape[1]+1),v.dtype);z[:,0]=bos;z[:,1:]=v[loc]
        return torch.from_numpy(z).cuda()
    return (pad(t,1).long(),pad(u,0),torch.from_numpy(r).cuda(),torch.from_numpy(c).cuda(),
            torch.from_numpy(sel<0).cuda(),legal[torch.from_numpy(sel[sel>=0]).long().cuda()])
def likelihood(inp):
    lp=policy.forward(inp)
    r=inp[2]
    n=inp[0].shape[0]
    return lp.new_zeros(n).scatter_add_(0,r,lp)/lp.new_zeros(n).scatter_add_(0,r,torch.ones_like(lp)).clamp_min(1)
reference=torch.full((len(y),),float('nan'),device='cuda')
def train(i):
    start=time.monotonic()
    rng=np.random.default_rng(cfg['seed']+i)
    ids=np.concatenate([rng.choice(len(y),B//2,p=p) for p in pools])
    assert y[ids].sum()==B//2
    opt.zero_grad(set_to_none=True)
    logs=[];costs=[]
    for idx in np.split(ids[np.argsort(lengths[ids])],B//8):
        inp=batch(idx)
        if reference[idx].isnan().any():
            with torch.no_grad():
                policy.net=ref
                reference[idx]=likelihood(inp)
                policy.net=net
        ll=likelihood(inp)
        positive=torch.from_numpy(y[idx]).cuda()
        margin=torch.where(positive,1.,-1.)*(ll-reference[idx])/temperature
        loss=softplus(-margin).sum()/B
        loss.backward()
        costs.append(loss.detach());logs.append(torch.stack([ll.detach(),positive.float()]))
    grad=torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
    opt.step()
    ll,mask=torch.cat(logs,1)
    return dict(step=i,loss=sum(costs).item(),keeperLL=ll[mask.bool()].mean().item(),
                nonkeeperLL=ll[~mask.bool()].mean().item(),grad=grad.item(),update=time.monotonic()-start)
def publish():
    tmp=ck.with_suffix('.tmp')
    torch.save(dict(step=step,model=net.state_dict(),optimizer=opt.state_dict(),history=history),tmp)
    tmp.replace(ck)
    save(out/'history.json',history)
    if step and step%5000==0 and not (out/f'policy-{step}.pt').exists():os.link(ck,out/f'policy-{step}.pt')
def evaluate(dest):
    stats=[]
    with bridge() as js, Renderer('cuda',microbatch=16,cpu_workers=4,resolution=384) as renderer:
        for j in range(4):
            if (out/'STOP').exists():return
            folder=dest/'reuse'/f'eval{j}'
            _,_,meta=collect(renderer,js,folder,cfg['evaluation_seed']+j,True)
            rows=json.load(gzip.open(folder/'rows.gz'))
            meta['counts']=sorted(x['nodes'] for x in rows if 'q' in x)
            assert len(meta['counts'])==meta['valid']
            stats.append(meta)
            save(dest/'reuse/eval.json',stats)
            print('Evaluation',step,j,meta['quality'])
    save(dest/'done.json',dict(finished=time.ctime()))
print('Restored',step)
publish()
while not (out/'STOP').exists():
    if step and step%5000==0 and not (out/str(step)/'done.json').exists():
        evaluate(out/str(step))
        continue
    step+=1
    history.append(train(step))
    if step%10==0 or step==1:
        print(time.ctime(),history[-1])
        if step%50==0:publish()
        else:save(out/'history.json',history)
publish()
