"""Run in keeper12088 with the frozen grammar_spatial_fit cache."""
from grammar_spatial_fit import *
x=(torch.cat(torch.load(R/'global.pt',weights_only=True)[:5],1)/math.sqrt(5)).cuda().double()
train=np.flatnonzero(f!=0)
test=np.flatnonzero(f==0)
assert not set(family[train])&set(family[test])
for seed in range(16):
    path=R/f'curve-{seed}.npz'
    if path.exists():continue
    order=np.random.default_rng(8760+seed).permutation(train)
    sizes=[608,1216,2431,4862,7294]+([] if seed else [len(train)])
    scores=[]
    for size in sizes:
        tr=order[:size]
        a=x[tr]
        c=a.mean(0);a-=c
        t=torch.from_numpy(y[tr]).cuda().double()
        def objective(u):
            w=torch.from_numpy(u).cuda()
            s=a@w[:-1]+.1*w[-1]
            err=s.sigmoid()-t
            loss=F.binary_cross_entropy_with_logits(s,t,reduction='sum')+.025*(w[:-1]@w[:-1])
            grad=torch.cat((a.T@err+.05*w[:-1],(.1*err.sum()).view(1)))
            return loss.item(),grad.cpu().numpy()
        u=minimize(objective,np.zeros(a.shape[1]+1))
        w=torch.from_numpy(u[:-1]).cuda()
        s=(x@w+.1*u[-1]-c@w).cpu().numpy()
        if size==len(train):
            np.testing.assert_allclose(s[test],np.load(R/'layers.npz')['s'][2,test],atol=.0002)
        scores.append(s)
    save(path,s=scores,sizes=sizes,order=order,ids=ids)
    print(seed,time.ctime())
