"""Frozen long-range patch geometry with a regularized residual head."""
assert json.loads(cfg.read_text())==config
source=Path('../keeper-spatial')
target=dict(np.load(source/'target.npz'))
mu=T(target['mu'])
basis=T(target['basis'])
dump(run/'target.npz',**target)
r,c=torch.meshgrid(torch.arange(14,device='cuda'),torch.arange(14,device='cuda'),indexing='ij')
r=r.flatten()
c=c.flatten()
idx=torch.arange(196,device='cuda')
opposites=[(13-r)*14+c,14*r+13-c,195-idx,c*14+r,(13-c)*14+13-r,c*14+13-r]
def describe(u):
    # B x 196 x 2 x 64, standardized components of two SigLIP layers.
    vec=F.normalize(u.permute(0,2,1,3),dim=-1)
    sim=vec@vec.transpose(-1,-2)
    feats=[]
    def stats(v):
        feats.extend([v.mean(-1),v.std(-1)])
    for other in opposites:
        keep=other!=idx
        stats(sim[:,:,idx[keep],other[keep]])
    for d in (1,3,6,9,12):
        for dr,dc in [(0,d),(d,0),(d,d),(d,-d)]:
            keep=(r+dr<14)&(c+dc<14)&(c+dc>=0)
            stats(sim[:,:,idx[keep],idx[keep]+dr*14+dc])
    distant=((r[:,None]-r)**2+(c[:,None]-c)**2>=36)
    stats(sim.masked_fill(~distant,-2).amax(-1))
    central=(r.float()-6.5)**2+(c.float()-6.5)**2<16
    masks=[r<7,r>=7,c<7,c>=7,central,~central]
    for i in (0,2,4):
        left=vec[:,:,masks[i]]
        right=vec[:,:,masks[i+1]]
        feats.extend([F.cosine_similarity(left.mean(2),right.mean(2),dim=-1),
                      (left.mean(2).norm(dim=-1)-right.mean(2).norm(dim=-1)).abs()])
    return torch.cat(feats,1)
paths=run/'geometry'
paths.mkdir(exist_ok=True)
parts=[]
start=0
for n,f in enumerate(sorted((source/'tokens').glob('[0-9][0-9][0-9].npy'))):
    dest=paths/f.name
    if not dest.exists():
        a=np.load(f,mmap_mode='c')
        avg=a.mean(1,dtype=np.float32)
        avg/=np.linalg.norm(avg,axis=2,keepdims=True)
        ref=x[start:start+len(a)].reshape(-1,5,2,768)[:,[0,2],1]*math.sqrt(10)
        np.testing.assert_allclose(avg,ref,rtol=0,atol=.001,equal_nan=False)
        u=torch.einsum('bpkd,kdc->bpkc',T(a)-mu,basis)
        g=torch.Generator(device='cuda').manual_seed(3100+n)
        perm=torch.rand(len(a),196,device='cuda',generator=g).argsort(1)
        shuffled=u.gather(1,perm[:,:,None,None].expand_as(u))
        values=torch.stack([describe(u),describe(shuffled)],dim=1).cpu().numpy()
        assert np.isfinite(values).all()
        np.save(paths/'tmp.npy',values)
        (paths/'tmp.npy').replace(dest)
    parts.append(np.load(dest))
    start+=len(parts[-1])
    if n%30==0:print(n,start,flush=True)
assert start==len(s)
X=T(np.concatenate(parts))
avg=X[train].mean(0)
std=X[train].std(0).clamp_min(1e-5)
X=((X-avg)/std).clamp(-5,5)
dump(run/'target.npz',**target,avg=avg.cpu().numpy(),std=std.cpu().numpy())
S=T(s)
Y=T(y[train])
out=dict(ev=ev,s=s[ev])
for j,key in enumerate(['intact','shuffled']):
    for seed in range(3):
        torch.manual_seed(114+seed)
        name=f'{key}-{seed}'
        def make():
            return nn.Sequential(nn.Linear(X.shape[2],32),nn.GELU(),nn.Dropout(.35),nn.Linear(32,1,bias=False)).cuda()
        net=make()
        opt=torch.optim.AdamW(net.parameters(),lr=.002,weight_decay=.05)
        if name not in state['done']:
            for i in range(begin(name,net,opt),120):
                opt.zero_grad()
                d=net(X[train,j]).flatten()
                z=S[train]+d
                L=F.binary_cross_entropy_with_logits(z,Y)+.02*d.square().mean()
                L.backward()
                nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
                opt.step()
                if (i+1)%30==0:snap(net,opt,i+1)
            with torch.no_grad():ref=net.eval()(X[ev,j]).flatten()
            finish(name)
        else:ref=None
        ck=load()['done'][name]
        assert ck['step']==120
        restored=make().eval()
        restored.load_state_dict(ck['weights'])
        torch.optim.AdamW(restored.parameters()).load_state_dict(ck['optimizer'])
        with torch.no_grad():
            d=restored(X[ev,j]).flatten()
            if ref is not None:torch.testing.assert_close(ref,d)
            out.setdefault(key,[]).append(d.cpu().numpy())
            print(name,'restored',float(d.std()),flush=True)
dump(run/'results.npz',**out)
