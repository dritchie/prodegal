"""Disposable epoch-9 AdamW trials. No policy checkpoints or production writes."""
from grammar_variance_trace import *
from dpp_reward import credit
from grammar_dino import REV
torch.set_num_threads(3)
net=load9()
initial={k:v.clone() for k,v in net.state_dict().items()}
if '--continuous' not in sys.argv:
    a=np.load(d/'scores.npz')
    din=np.load(d/'dinov2.npz')
    assert din['revision']==REV
    traces=sum([json.load(gzip.open(d/f'{j}.gz')) for j in range(4)],[])
def inputs(ids):
    n=max(len(traces[i]) for i in ids)
    t=np.zeros((len(ids),n+1),np.int64);u=np.zeros_like(t,dtype=np.float32)
    t[:,0]=1
    legal=[];rows=[];cols=[];num=[]
    for r,i in enumerate(ids):
        for j,(token,x,choices) in enumerate(traces[i]):
            t[r,j+1]=token;u[r,j+1]=x
            if len(choices)==1:continue
            rows.append(r);cols.append(j);num.append(not choices)
            if choices:legal.append(choices)
    mask=np.zeros((len(legal),net.embed.num_embeddings),bool)
    for i,choices in enumerate(legal):mask[i,choices]=True
    return tuple(torch.as_tensor(v,device='cuda') for v in (t,u,rows,cols,num,mask))
def forward(inp):
    t,u,r,c,num,mask=inp
    with torch.autocast('cuda',dtype=torch.bfloat16,enabled=amp):
        h=net.hidden(t[:,:-1],u[:,:-1])[r,c]
        lp=torch.empty(len(r),device='cuda')
        lp[num]=numeric_log('mixture',net.readout(h[num]),u[r[num],c[num]+1])
        z=net.scores(h[~num]).masked_fill(~mask,-torch.inf)
        lp[~num]=z.log_softmax(1).gather(1,t[r[~num],c[~num]+1,None]).flatten()
    assert lp.isfinite().all()
    return lp
def group(ix):
    _,adv,*_=credit(a['q'][ix],din['x'][ix],a['nodes'][ix],4.,center=din['center'])
    items=[]
    for j in range(0,len(ix),8):
        inp=inputs(ix[j:j+8])
        with torch.no_grad():old=forward(inp)
        items.append((inp,old,torch.tensor(adv[j:j+8],device='cuda').float()))
    return items
def update(items,optimizer,mode):
    optimizer.zero_grad(set_to_none=True)
    for inp,old,adv in items:
        ratio=(forward(inp)-old).exp()
        w=adv[inp[2]]
        loss=-torch.minimum(w*ratio,w*ratio.clamp(.8,1.2)).sum()/(len(items)*8)
        loss.backward()
    norms=[]
    for params in sets:
        norm=torch.cat([p.grad.flatten() for p in params]).norm()
        norms.append(norm.item())
        if mode=='split':torch.nn.utils.clip_grad_norm_(params,1.,error_if_nonfinite=True)
    if mode!='split':torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
    optimizer.step()
    return norms
@torch.no_grad()
def evaluate(items):
    logratio=[];nums=[];seq=[];objectives=[]
    for inp,old,adv in items:
        z=forward(inp)-old
        logratio.append(z);nums.append(inp[4])
        seq.append(torch.zeros(len(adv),device='cuda').scatter_add_(0,inp[2],z))
        w=adv[inp[2]];r=z.exp()
        objectives.append(torch.minimum(w*r,w*r.clamp(.8,1.2))-w)
    z=torch.cat(logratio).double();num=torch.cat(nums)
    l=torch.cat(seq).double()
    ess=(1/l.softmax(0).square().sum()/len(l)).item()
    kl=z.expm1()-z
    return dict(kl=kl.mean().item(),number=kl[num].mean().item(),token=kl[~num].mean().item(),
                clip=((z.exp()-1).abs()>.2).double().mean().item(),ess=ess,
                ratio90=l.abs().quantile(.9).item(),objective=torch.cat(objectives).sum().item()/len(l))
sets=[list(net.readout.parameters()),[p for k,p in net.named_parameters() if not k.startswith('readout.')]]
def run(name='trials',use_amp=True):
    global amp
    amp=use_amp
    out=d/name
    out.mkdir(exist_ok=True)
    for B in [32,128]:
        net.load_state_dict(initial)
        groups=[group(np.arange(i,i+B)) for i in range(0,256,B)]
        for j,items in enumerate(groups):
            path=out/f'{B}-{j}.json'
            if path.exists():continue
            val=groups[(j+1)%len(groups)]
            result={}
            for mode,lr,mult in [('global',1.,1.),('split',1.,1.),('half numeric',1.,.5),('double numeric',1.,2.),('half all',.5,1.),('quarter all',.25,1.)]:
                net.load_state_dict(initial)
                opt=torch.optim.AdamW([dict(params=ps,lr=1e-6*lr*factor) for ps,factor in zip(sets,[mult,1.])],weight_decay=0.,fused=True)
                result[mode]=[]
                start=time.monotonic()
                for step in range(4):
                    norms=update(items,opt,mode)
                    result[mode].append(dict(norms=norms,train=evaluate(items),test=evaluate(val)))
                print(B,j,mode,round(time.monotonic()-start,2))
            save(path,result)
if __name__=='__main__':run()
