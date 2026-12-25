"""Controlled policy gradient diagnostic on one unknown scalar per held-out graph."""
from number_train import *
import struct
def rank(v):
    u=int.from_bytes(struct.pack('>d',v),'big')
    return (2**64-1-u) if u>>63 else u+2**63
def unrank(r):
    return struct.unpack('>d',((r-2**63) if r>>63 else 2**64-1-r).to_bytes(8,'big'))[0]
def targets(data,count):
    rng=random.Random(3392)
    result=[]
    ix={int(row[1]):row for row in data.index}
    keys=set(data.schema['keys'])
    for line in gzip.open(data.root/'raw.gz','rt'):
        split,i,a=json.loads(line)
        if split!=2:continue
        candidates=[j for j,t in enumerate(a) if isinstance(t,list) and t[0] in keys and t[2]<t[3] and len(t[-1])==8]
        if not candidates:continue
        j=rng.choice(candidates);key,x,l,h,b=a[j]
        k=data.schema['keys'].index(key)
        _,_,p,_,q,_=ix[i]
        bp=1+sum(1 if isinstance(t,str) else len(t[-1]) for t in a[:j])
        result.append((i,int(p),int(q),bp,j+1,k,rank(l),rank(h),unit(x,data.schema['stats'][k])))
        if len(result)==count:break
    return result

def conditional(m,data,t,draws):
    i,p,q,bp,j,k,lo,hi,target=t
    device=m.embed.weight.device
    byte=m.mode=='byte'
    x=data.seq[0][p:p+bp] if byte else data.seq[1][q:q+j]
    u=np.zeros(bp,'f') if byte else data.seq[2][q:q+j]
    x=torch.as_tensor(x,dtype=torch.long,device=device)[None]
    u=torch.as_tensor(u,device=device)[None]
    h=m.hidden(x,u)[:,-1]
    if not byte:
        z=m.readout(h).expand(draws,-1)
        if m.mode=='mixture':
            y=sample_mix(z.detach())
            return y,numeric_log(m.mode,z,y)
        lp=numeric_log(m.mode,z)
        ids=lp[0].detach().exp().multinomial(draws,replacement=True)
        return (ids+.5)/256,lp[0,ids]
    # Generate bytes conditionally, preserving the exact prefix-dependent grammar masks.
    with torch.no_grad():
        prev=x.expand(draws,-1)
        candidates=[0]*draws
        masks=[]
        axis=torch.arange(256,device=device)[None]
        for shift in range(56,-1,-8):
            logits=m.scores(h) if shift==56 else m.scores(m.hidden(prev,None)[:,-1])
            left=torch.tensor([max(0,(lo-v)>>shift) for v in candidates],device=device)
            right=torch.tensor([min(255,(hi-v)>>shift) for v in candidates],device=device)
            mask=(axis<left[:,None])|(axis>right[:,None])
            b=logits[:,4:260].masked_fill(mask,-torch.inf).softmax(-1).multinomial(1)
            masks.append(mask)
            candidates=[v+(int(a)<<shift) for v,a in zip(candidates,b.flatten().tolist())]
            prev=torch.cat([prev,4+b],1)
    y=torch.tensor([unit(unrank(v),data.schema['stats'][k]) for v in candidates],device=device,dtype=torch.float32)
    logits=m.scores(m.hidden(prev[:,:-1],None)[:,-8:])[...,4:260]
    lp=logits.masked_fill(torch.stack(masks,1),-torch.inf).log_softmax(-1)
    return y,lp.gather(2,(prev[:,-8:]-4)[...,None]).squeeze(-1).sum(1)
def probe(m,data,count=64,repeats=8,draws=8):
    # Each repeat sees the same fixed prefix set. Only the numerical actions vary.
    device=m.embed.weight.device
    cases=targets(data,count)
    assert len(cases)==count
    m.eval()
    torch.manual_seed(717)
    samples=[];mean=None;norms=[]
    for r in range(repeats):
        m.zero_grad(set_to_none=True)
        vals=[]
        for t in cases:
            y,lp=conditional(m,data,t,draws)
            reward=-(y-t[-1]).abs()
            adv=(reward-reward.mean())*draws/(draws-1)
            loss=-(adv.detach()*lp).mean()/count
            loss.backward()
            vals.append(y.detach())
        grad=torch.cat([p.grad.flatten() for p in m.parameters() if p.grad is not None]).float()
        assert grad.isfinite().all()
        norms.append(grad.square().sum().item())
        mean=grad/repeats if mean is None else mean+grad/repeats
        samples.append(torch.stack(vals))
    y=torch.cat(samples,1)
    actual=torch.tensor([t[-1] for t in cases],device=device)[:,None]
    mae=(y-actual).abs().mean()
    pair=torch.cdist(y[:,:,None],y[:,:,None],p=1)
    crps=mae-.5*pair.sum()/(count*y.shape[1]*(y.shape[1]-1))
    trace=(sum(norms)-repeats*mean.square().sum().item())/(repeats-1)
    # A normalized small step on a disposable model. Resample with common seeds.
    with torch.no_grad():
        offset=0
        for p in m.parameters():
            if p.grad is None:continue
            p.add_(mean[offset:offset+p.numel()].view_as(p),alpha=-.01/max(1e-12,mean.norm().item()))
            offset+=p.numel()
        torch.manual_seed(717)
        after=torch.stack([conditional(m,data,t,draws)[0] for t in cases])
    return dict(cases=len(cases),repeats=repeats,draws=draws,normalized_mae=mae.item(),crps=crps.item(),
                gradient_variance_trace=trace,signal_squared=mean.square().sum().item()-trace/repeats,
                paired_gain=((y[:,:draws]-actual).abs()-(after-actual).abs()).mean().item())
