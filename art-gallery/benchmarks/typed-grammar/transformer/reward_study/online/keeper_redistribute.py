"""Same-data reweighting controls using frozen family-fold estimates."""
assert json.loads(cfg.read_text())==config
o=np.load('../keeper-crossfit/results.npz')
np.testing.assert_array_equal(train,o['train'])
difficulty=o['oof']
positive=y[train]
hard=positive&(difficulty<-1)
print('hard',hard.sum(),flush=True)
out=dict(ev=ev)
mu=T(x[train]).double().mean(0)
dump(run/'target.npz',mu=mu.cpu().numpy(),oof=difficulty,fold=o['fold'])
confident=positive&(difficulty>=1)
accepted=positive&(difficulty>=0)
near=positive&(difficulty>=-1)&(difficulty<0)
print('confident, accepted, near',confident.sum(),accepted.sum(),near.sum(),flush=True)
for name in ['plain','confident','half','accepted','near','smooth','random']:
    weights=np.ones(len(train))
    if name!='plain':
        donors=accepted if name in ['accepted','near','random'] else confident
        recipients=near if name=='near' else hard
        fraction=.5 if name=='half' else .9
        weights[donors]-=fraction
        weights[recipients]+=fraction*donors.sum()/recipients.sum()
        if name=='smooth':
            p=1/(1+np.exp(-difficulty[positive]))
            weights[positive]=1+1.2*(p.mean()-p)
        if name=='random':
            weights[positive]=np.random.default_rng(979).permutation(weights[positive])
    assert weights.min()>0 and np.all(weights[~positive]==1)
    np.testing.assert_allclose(weights[positive].sum(),positive.sum())
    weight=T(weights).double()
    fit=train
    X=T(x[fit]).double()-mu
    Y=T(y[fit]).double()
    net=nn.Linear(7680,1,device='cuda',dtype=torch.float64)
    nn.init.zeros_(net.weight)
    nn.init.zeros_(net.bias)
    def make(m):
        return torch.optim.LBFGS(m.parameters(),history_size=12,max_iter=20,line_search_fn='strong_wolfe',tolerance_grad=1e-7,tolerance_change=1e-11)
    opt=make(net)
    def pred(m,u):return (u@m.weight.T).flatten()+.1*m.bias
    def closure():
        opt.zero_grad()
        L=F.binary_cross_entropy_with_logits(pred(net,X),Y,weight=weight,reduction='sum')+.025*net.weight.square().sum()
        L.backward()
        return L
    if name not in state['done']:
        for step in range(begin(name,net,opt),30):
            opt.step(closure)
            closure()
            grad=sum(p.grad.square().sum() for p in net.parameters()).sqrt().item()
            snap(net,opt,step+1)
            if grad<.0002:break
        assert grad<.001,grad
        finish(name)
    ck=load()['done'][name]
    net.load_state_dict(ck['weights'])
    opt=make(net)
    opt.load_state_dict(ck['optimizer'])
    closure()
    grad=sum(p.grad.square().sum() for p in net.parameters()).sqrt().item()
    assert grad<.001,grad
    with torch.no_grad():out[name]=pred(net,T(x[ev]).double()-mu).cpu().numpy()
    print(name,weights.sum(),grad,flush=True)
    del X
dump(run/'results.npz',**out)
