"""Intermediate features with keeper_moe's PCA-routed residual experts."""
from grammar_spatial_fit import *
x=(torch.cat(torch.load(R/'global.pt',weights_only=True)[:5],1)/math.sqrt(5)).cuda().double()
for j in [1,2,3,4,0]:
    tr=np.flatnonzero((f!=0)&(f!=j)); te=np.flatnonzero(f==j)
    assert not set(family[tr])&set(family[te])
    c=x[tr].mean(0)
    h=x[tr]-c
    v=torch.from_numpy(np.random.default_rng(502).normal(size=(h.shape[1],32))).cuda()
    for _ in range(6):v=torch.linalg.qr(h.T@(h@v))[0]
    z=h@v
    val,vec=torch.linalg.eigh(z.T@z/len(h))
    v=v@vec[:,-16:]/val[-16:].sqrt()
    def design(h):
        one=h.new_ones(len(h),1)
        return torch.cat([h,.1*one],1),torch.cat([h@v,one],1)*.15
    xx,z=design(h);xt,zt=design(x[te]-c)
    t=torch.from_numpy(y[tr]).cuda().double()
    n=xx.shape[1]
    def parts(z,u):
        a=u[n:].reshape(2,17,-1)
        p=(z@a[0]).softmax(1)
        e=z@a[1]
        return a,p,e,(p*e).sum(1)
    def fg(u):
        u=torch.from_numpy(u).cuda()
        w=u[:n]
        s=xx@w
        if len(u)>n:
            a,p,e,m=parts(z,u)
            s+=m
        loss=F.binary_cross_entropy_with_logits(s,t,reduction='sum')+.025*(w[:-1]@w[:-1])
        err=s.sigmoid()-t
        grad=xx.T@err
        grad[:-1]+=.05*w[:-1]
        if len(u)>n:
            d=err[:,None]*p
            ga=torch.stack([z.T@(d*(e-m[:,None])),z.T@d])+price*a
            loss+=.5*(price*a*a).sum()
            grad=torch.cat([grad,ga.flatten()])
        return loss.item(),grad.cpu().numpy()
    w=minimize(fg,np.zeros(n))
    np.testing.assert_allclose((xt@torch.from_numpy(w).cuda()).cpu().numpy(),np.load(R/'layers.npz')['s'][2,te],atol=.0002)
    for i,(k,r,g) in enumerate((k,r,g) for g in (1.,.01) for k in (2,4) for r in (.1,1.,10.)):
        path=R/f'combo_moe{i}-{j}.npz'
        if path.exists():continue
        price=x.new_tensor([g,r])[:,None,None]
        scores=[];routes=[];params=[]
        for seed in (123,456,789):
            a=np.random.default_rng(seed).normal(0,.4,(2,17,k))
            a[1]=0
            u=minimize(fg,np.r_[w,a.ravel()],max_iter=4000)
            params.append(u)
            u=torch.from_numpy(u).cuda()
            _,p,_,m=parts(zt,u)
            scores.append((xt@u[:n]+m).cpu().numpy())
            routes.append(p.std(0,correction=0).mean().item())
        extra=dict(center=c.cpu().numpy(),basis=v.cpu().numpy(),params=params) if j==0 else {}
        save(path,s=scores,routing=routes,config=[k,r,g],**extra)
        print(j,i,np.mean(routes),time.ctime())
