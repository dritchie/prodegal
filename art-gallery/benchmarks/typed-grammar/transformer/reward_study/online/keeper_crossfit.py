"""Out-of-family predictions for every construction image."""
assert json.loads(cfg.read_text())==config
fam=np.concatenate([labs[3]['oldfam']]+[l['fam'] for l in labs[1:]])[train]
groups,gi=np.unique(fam,return_inverse=True)
fold=np.random.default_rng(857).permutation(len(groups))[gi]%5
dump(run/'target.npz',family=fam,fold=fold)
out=np.zeros(len(train))
centers=[]
for j in range(5):
    name=f'fold{j}'
    fit=train[fold!=j]
    hold=train[fold==j]
    assert not np.intersect1d(fam[fold==j],fam[fold!=j]).size
    X=T(x[fit]).double()
    mu=X.mean(0)
    X-=mu
    centers.append(mu.cpu().numpy())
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
        L=F.binary_cross_entropy_with_logits(pred(net,X),Y,reduction='sum')+.025*net.weight.square().sum()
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
    with torch.no_grad():out[fold==j]=pred(net,T(x[hold]).double()-mu).cpu().numpy()
    print(name,len(hold),grad,flush=True)
    del X
dump(run/'target.npz',family=fam,fold=fold,centers=np.array(centers))
dump(run/'results.npz',train=train,fold=fold,oof=out)
