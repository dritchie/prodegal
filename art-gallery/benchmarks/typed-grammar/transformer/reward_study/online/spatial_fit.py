"""Endymion only. Frozen patch comparator, pooled controls and rank-4 adaptation."""
import torch as t, numpy as np, time,sys
extra="--extra" in sys.argv
from pathlib import Path
import torch.nn as nn
import torch.nn.functional as F
d=Path(__file__).parent
t.set_num_threads(2)
t.set_float32_matmul_precision('high')
c=t.load(d/'cache.pt',map_location='cuda',weights_only=True)
z=np.load(d/'split.npz')
cuda=lambda a:t.as_tensor(a,device='cuda')
g=cuda(z['g']);y=cuda(z['y']).float();w=cuda(z['w']).float()
base=c['pre'];hid=c['mlp']
def norm(a):return F.layer_norm(a,(768,),c['weight'],c['bias'],c['eps'])
patch=norm(base.float())
pooled=F.normalize(patch.mean(1))
tips=cuda(z['x']).float()
both=t.cat([tips,pooled],1)/2**.5
patch=F.normalize(patch,dim=-1) if extra else F.normalize(patch.reshape(-1,7,2,7,2,768).mean((2,4)).reshape(-1,49,768),dim=-1)
coord=t.linspace(-1,1,14 if extra else 7,device='cuda')
pos=t.cartesian_prod(coord,coord)
pos=t.cat([pos,pos.abs(),pos.square()],1)
np.save(d/'pooled.npy',pooled.cpu().numpy())

class Comparator(nn.Module):
    def __init__(self,mode):
        super().__init__()
        self.mode=mode
        self.proj=nn.Linear(768,32,bias=False)
        self.xy=nn.Linear(6,32,bias=False)
        self.global_score=nn.Linear(768,1,bias=False)
        self.read=nn.Sequential(nn.Linear(96,32),nn.GELU(),nn.Linear(32,1,bias=False))
    def forward(self,ids,ij):
        a,b=ij.unbind(-1)
        u=pooled[ids]
        p=u[:,None] if self.mode=='pair' else patch[ids]
        h=self.proj(p)*12
        if self.mode in ('spatial','fine'):h=h+.12*self.xy(pos)
        h=t.tanh(h)
        def judge(l,r):
            # Soft patch correspondence and a learned, pair-dependent local vote.
            aligned=(l@r.transpose(1,2)/1.5).softmax(-1)@r
            return self.read(t.cat([l,aligned,l*aligned],-1)).mean(1).squeeze(-1)
        s=self.global_score(u).flatten()
        return s[a]-s[b]+judge(h[a],h[b])-judge(h[b],h[a])

class Scalar(nn.Module):
    def __init__(self,adapt):
        super().__init__()
        self.read=nn.Linear(768,1,bias=False)
        self.adapt=adapt
        if adapt:
            self.down=nn.Linear(3072,4,bias=False)
            self.up=nn.Linear(4,768,bias=False)
            nn.init.zeros_(self.up.weight)
    def forward(self,ids,ij):
        if self.adapt:
            # fc2 is followed by residual addition and the final layer norm.
            with t.autocast('cuda',dtype=t.float16):
                residual=self.up(self.down(hid[ids]))
            u=F.normalize(norm(base[ids].float()+residual.float()).mean(1))
        else:u=pooled[ids]
        s=self.read(u).flatten()
        return s[ij[:,0]]-s[ij[:,1]]
def batch(model,ix,reverse=False):
    items=g[ix].reshape(-1,2)
    if reverse:items=items.flip(1)
    ids,ij=t.unique(items,return_inverse=True)
    return model(ids,ij).reshape(-1,6)
def fit(mode,train,seed):
    t.manual_seed(seed)
    model=(Scalar(mode!='scalar') if mode in ('lora','scalar','slow') else Comparator(mode)).cuda()
    if mode in ('lora','slow'):
        groups=[dict(params=model.read.parameters()),dict(params=[model.down.weight,model.up.weight],lr=.0002 if mode=='slow' else .002)]
    else:groups=model.parameters()
    opt=t.optim.AdamW(groups,lr=.05 if mode in ('scalar','lora','slow') else .004,weight_decay=.01)
    ix=cuda(np.flatnonzero(train));res=[]
    chunk=48
    for epoch in range(1,17):
        for sub in ix[t.randperm(len(ix),device='cuda')].split(chunk):
            m=batch(model,sub)
            loss=(F.binary_cross_entropy_with_logits(m,y[sub],reduction='none')*w[sub]).sum()/w[sub].sum()
            opt.zero_grad(set_to_none=True);loss.backward()
            t.nn.utils.clip_grad_norm_(model.parameters(),1.)
            opt.step()
        if epoch in (1,2,4,8,16):
            with t.no_grad():
                scores=t.cat([batch(model,s) for s in t.arange(len(g),device='cuda').split(40)])
                if epoch==1:
                    check=batch(model,t.arange(40,device='cuda'),True)
                    assert (scores[:40]+check).abs().max()<.002
                assert t.isfinite(scores).all()
                res.append(scores.cpu().numpy())
    if mode in ('lora','slow'):assert model.up.weight.abs().max()>0
    return np.stack(res)
ok=z['ok'];fold=z['fold']
for mode in (['slow','fine'] if extra else ['pair','spatial','scalar','lora']):
    tic=time.time()
    runs=[]
    for seed in [37,41,43]:
        path=d/f'{mode}-{seed}.npz'
        if path.exists():continue
        full=fit(mode,ok,seed)
        cv=np.empty_like(full)
        for i in range(10):
            mask=fold==i
            fitmask=ok&~mask
            assert not set(z['family'][fitmask])&set(z['family'][mask])
            cv[:,mask]=fit(mode,fitmask,seed)[:,mask]
        np.savez(path,full=full,cv=cv)
        print(mode,seed,round(time.time()-tic,1),flush=True)
