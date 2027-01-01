"""Pairwise corrections to family-held-out logits. Shared prelude in keeper_five.py."""
assert json.loads(cfg.read_text())==config
o=np.load('../keeper-crossfit/results.npz')
np.testing.assert_array_equal(o['train'],train)
base=o['oof']
pos=y[train]
mu=T(x[train]).double().mean(0)
X=T(x[train]).double()-mu
B=torch.tensor(base,device='cuda',dtype=torch.float64)
group=np.load('../keeper-within/results.npz')['group'][train]
U=F.normalize(X.float(),dim=1)
out=dict(ev=ev)
target=dict(mu=mu.cpu().numpy(),oof=base,fold=o['fold'],group=group)
for name in ['matched','permuted','hard','all','top','closest']:
    keep=np.flatnonzero(pos&(base<0)&(base>=-1))
    if name=='hard':keep=np.flatnonzero(pos&(base<-1))
    if name=='all':keep=np.flatnonzero(pos)
    K=torch.as_tensor(keep,device='cuda')
    choices=1 if name=='closest' else 8
    nn=np.empty((len(keep),choices),int)
    sim=[]
    for j in np.unique(group):
        local=np.flatnonzero(group[keep]==j)
        reject=np.flatnonzero((group==j)&~pos)
        if name=='top':reject=reject[np.argsort(base[reject])[-max(8,len(reject)//5):]]
        dist=U[keep[local]]@U[reject].T
        nn[local]=reject[dist.topk(choices,dim=1).indices.cpu().numpy()]
        if name=='permuted':
            nn[local]=nn[np.random.default_rng(758+j).permutation(local)]
    assert not pos[nn].any() and (group[keep,None]==group[nn]).all()
    R=torch.as_tensor(nn,device='cuda')
    out['cos_'+name]=((U[K,None,:]*U[R]).sum(-1).mean()).cpu().numpy()
    target[name]=np.column_stack((keep,nn))
    dump(run/'target.npz',**target)
    net=torch.nn.Linear(7680,1,bias=False,device='cuda',dtype=torch.float64)
    torch.nn.init.zeros_(net.weight)
    def make():
        return torch.optim.LBFGS(net.parameters(),history_size=12,max_iter=15,line_search_fn='strong_wolfe',tolerance_grad=1e-8,tolerance_change=1e-11)
    opt=make()
    def closure():
        opt.zero_grad()
        d=net(X).flatten()
        z=B+d
        loss=F.softplus(z[R]-z[K,None]).mean()
        anchor=.5
        L=1000*(loss+anchor*d.square().mean()+.0005*net.weight.square().sum())
        L.backward()
        return L
    if name not in state['done']:
        for step in range(begin(name,net,opt),40):
            opt.step(closure)
            closure()
            grad=net.weight.grad.norm().item()
            snap(net,opt,step+1)
            if grad<.0001:break
        assert grad<.001,grad
        finish(name)
    ck=load()['done'][name]
    net.load_state_dict(ck['weights'])
    opt=make()
    opt.load_state_dict(ck['optimizer'])
    closure()
    assert net.weight.grad.norm().item()<.001
    with torch.no_grad():out[name]=net(T(x[ev]).double()-mu).flatten().cpu().numpy()
    print(name,len(K),len(R),out[name].std(),flush=True)
dump(run/'results.npz',**out)
