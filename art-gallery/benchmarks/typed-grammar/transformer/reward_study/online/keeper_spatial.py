"""Train on the frozen 14x14 grids after keeper_spatial_extract.sh.
The launcher prepends the shared survey split and rolling checkpoint code."""
assert json.loads(cfg.read_text())==config
torch.set_float32_matmul_precision('high')
cache=run/'tokens'
def grids():
    start=0
    for f in sorted(cache.glob('[0-9][0-9][0-9].npy')):
        a=np.load(f,mmap_mode='c')
        if not (run/'target.npz').exists():
            avg=a.mean(axis=1,dtype=np.float32)
            avg/=np.linalg.norm(avg,axis=2,keepdims=True)
            ref=x[start:start+len(a)].reshape(-1,5,2,768)[:,[0,2],1]*math.sqrt(10)
            np.testing.assert_allclose(avg,ref,rtol=0,atol=.001,equal_nan=False)
        yield start,a
        start+=len(a)
    assert start==len(s)
target=run/'target.npz'
if not target.exists():
    # Eight random positions per construction image; no selection or test data.
    rng=np.random.default_rng(332)
    samples=[]
    for start,a in grids():
        ids=train[(train>=start)&(train<start+len(a))]-start
        if len(ids):samples.append(a[ids[:,None],rng.integers(196,size=(len(ids),8))].reshape(-1,2,768))
    u=T(np.concatenate(samples))
    mu=u.mean(0)
    bases=[]
    for j in range(2):
        v=u[:,j]-mu[j]
        cov=(v.T@v/len(v)).cpu().double()
        vals,vecs=torch.linalg.eigh(cov)
        bases.append((vecs[:,-64:]/vals[-64:].clamp_min(1e-7).sqrt()).float().numpy())
    dump(target,mu=mu.cpu().numpy(),basis=np.stack(bases),extract=(run/'extract.py').read_text())
    del u,samples,v
target=dict(np.load(target))
mu=T(target['mu'])
basis=T(target['basis'])
X=torch.empty(len(s),196,128,dtype=torch.float16,device='cuda')
for start,a in grids():
    projected=torch.einsum('bpkd,kdc->bpkc',T(a)-mu,basis).flatten(2)
    assert torch.isfinite(projected).all()
    X[start:start+len(a)]=projected.half()
del projected
print('Projected grids',X.shape,flush=True)
class Head(nn.Module):
    def __init__(self,mode):
        super().__init__()
        self.mode=mode
        self.stem=nn.Sequential(nn.Linear(128,64),nn.LayerNorm(64),nn.GELU())
        if mode in ('grid','shuffle'):
            axis=torch.linspace(-1,1,14)
            r,c=torch.meshgrid(axis,axis,indexing='ij')
            self.register_buffer('coords',torch.stack([r,c,r*r+c*c])[None])
            self.local=nn.Sequential(nn.Conv2d(67,32,3,padding=1),nn.GELU(),nn.Conv2d(32,64,3,padding=1),nn.GELU())
        self.read=nn.Sequential(nn.LayerNorm(128),nn.Dropout(.3),nn.Linear(128,48),nn.GELU(),nn.Linear(48,1))
    def forward(self,v):
        if self.mode=='pool':v=v.mean(1,keepdim=True)
        h=self.stem(v)
        if hasattr(self,'local'):
            u=h.transpose(1,2).reshape(-1,64,14,14)
            u=self.local(torch.cat([u,self.coords.expand(len(u),-1,-1,-1)],1))
            h=h+u.flatten(2).transpose(1,2)
        return self.read(torch.cat([h.mean(1),h.amax(1)],1)).flatten()
def shuffled(v,generator=None):
    perm=torch.rand(v.shape[:2],device='cuda',generator=generator).argsort(1)
    return v.gather(1,perm[:,:,None].expand_as(v))
def evaluate(net,permute=False):
    g=torch.Generator(device='cuda').manual_seed(779)
    with torch.no_grad():
        a=[]
        for i in range(0,len(ev),128):
            u=X[ev[i:i+128]].float()
            a.append(net(shuffled(u,g) if permute else u))
        return torch.cat(a).cpu().numpy()
pos=train[y[train]]
neg=train[~y[train]]
out=dict(ev=ev,s=s[ev])
for mode in ['pool','bag','grid','shuffle']:
    for seed in range(3):
        name=f'{mode}-{seed}'
        torch.manual_seed(128+seed)
        net=Head(mode).cuda()
        opt=torch.optim.AdamW(net.parameters(),lr=.001,weight_decay=.04)
        if name not in state['done']:
            for i in range(begin(name,net,opt),320):
                rng=np.random.default_rng(10000*seed+128+i)
                ii=np.r_[rng.choice(pos,32,replace=False),rng.choice(neg,96,replace=False)]
                v=X[ii].float()
                if mode=='shuffle':v=shuffled(v)
                opt.zero_grad()
                pred=net(v)
                loss=F.binary_cross_entropy_with_logits(pred,T(y[ii]))
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(),2.,error_if_nonfinite=True)
                opt.step()
                if (i+1)%80==0:snap(net,opt,i+1)
            with torch.no_grad():ref=net.eval()(X[ev[:32]].float())
            finish(name)
        else:ref=None
        ck=load()['done'][name]
        assert ck['step']==320
        fresh=Head(mode).cuda().eval()
        fresh.load_state_dict(ck['weights'])
        torch.optim.AdamW(fresh.parameters()).load_state_dict(ck['optimizer'])
        with torch.no_grad():
            if ref is not None:torch.testing.assert_close(ref,fresh(X[ev[:32]].float()))
        pred=evaluate(fresh,mode=='shuffle')
        out.setdefault(mode,[]).append(pred)
        if mode=='grid':out.setdefault('scrambled',[]).append(evaluate(fresh,True))
        if mode=='bag':np.testing.assert_allclose(pred,evaluate(fresh,True),atol=.0001)
        print(name,'restored',float(pred.std()),flush=True)
dump(run/'results.npz',**out)
