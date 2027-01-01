"""Pairwise corrections to family-held-out logits. Shared prelude in keeper_five.py."""
assert json.loads(cfg.read_text())==config
o=np.load('../keeper-crossfit/results.npz')
np.testing.assert_array_equal(o['train'],train)
base=o['oof']
pos=y[train]
mu=T(x[train]).double().mean(0)
X=T(x[train]).double()-mu
B=torch.tensor(base,device='cuda',dtype=torch.float64)
dump(run/'target.npz',mu=mu.cpu().numpy(),oof=base,fold=o['fold'])
out=dict(ev=ev)
for name in ['boundary','hard','broad','random','large','point']:
    # Freeze all pairs before optimization. Primary uses misses within one logit.
    keep=np.flatnonzero(pos&(base<0)&(base>=-1))
    if name=='hard':keep=np.flatnonzero(pos&(base<-1))
    if name=='broad':keep=np.flatnonzero(pos)
    reject=np.flatnonzero(~pos)
    if name=='random':reject=np.random.default_rng(241).choice(reject,512,replace=False)
    else:reject=reject[np.argsort(base[reject])[-512:]]
    K=torch.as_tensor(keep,device='cuda')
    R=torch.as_tensor(reject,device='cuda')
    net=torch.nn.Linear(7680,1,bias=False,device='cuda',dtype=torch.float64)
    torch.nn.init.zeros_(net.weight)
    def make():
        return torch.optim.LBFGS(net.parameters(),history_size=12,max_iter=15,line_search_fn='strong_wolfe',tolerance_grad=1e-8,tolerance_change=1e-11)
    opt=make()
    def closure():
        opt.zero_grad()
        d=net(X).flatten()
        z=B+d
        if name=='point':
            loss=.5*(F.softplus(-z[K]).mean()+F.softplus(z[R]).mean())
        else:loss=F.softplus(z[R][None,:]-z[K][:,None]).mean()
        anchor=.1 if name=='large' else .5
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
