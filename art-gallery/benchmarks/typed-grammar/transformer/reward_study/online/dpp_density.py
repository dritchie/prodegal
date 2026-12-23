"""Counterfactual replay of bounded, pairwise similarity costs on fresh batches."""
from dpp_pressure import pool,D,O,k,np,json
for name in ['dino','dino1250']:
    if name=='dino':k.dinodata={}
    z=np.load(D/f'dpp/{name}.npz')
    k.dinodata.update(zip(z['keys'],zip(z['hashes'],z['x'][:,1])))
ref=pool(1000,False)[0]
mean=ref.mean(0)
res={}
for step in (1000,2500,1250):
    X,d,q,_=pool(step,False);Y,h,p,b=pool(step,True)
    y=np.array([r['vote'][1]=='Kept' for r in b],int)
    g=X@X.T;c=Y@X.T
    cen=k.norm(Y-mean)@k.norm(X-mean).T
    rng=np.random.default_rng(step)
    mixes=[0,.05,.1,.15,.2,.25]
    sets=[]
    for _ in range(48):
        a,e=rng.permutation(np.flatnonzero(d)),rng.permutation(np.flatnonzero(~d))
        sets.append([np.r_[a[:round(127*f)],e[:127-round(127*f)]] for f in mixes]+[rng.choice(len(X),127,replace=False)])
    ids=np.stack(sets).reshape(-1,127)
    A=np.zeros((len(ids),len(X)))
    np.put_along_axis(A,ids,1.,axis=1)
    dens=[(A@np.maximum(0,cen.T)**2)/127,(A@np.exp((c.T-1)/.1))/127]
    for head in p:
        if step==1000 and head!='R0 linear':continue
        vals=[]
        for ix in ids:
            w=np.sqrt(q[head][ix]/.1)
            inv=np.linalg.inv(np.eye(len(ix))+g[np.ix_(ix,ix)]*w*w[:,None])
            m=c[:,ix]*w
            vals.append(np.log1p((p[head]/.1)*(1-((m@inv)*m).sum(1))))
        vals=np.stack(vals)
        for desc,density in zip(['centered','rbf'],dens):
            for weight in (0,1,2,4,8,12,16):
                net=(vals-weight*density).reshape(len(sets),-1,len(Y))
                gap=(net[:,:,h].mean(2)-net[:,:,~h].mean(2)).mean(0)/net.std(2).mean(0)
                mu=net[:,-1].mean(0)
                info=k.summary(y,mu,h)
                print(step,head,desc,weight,np.round(gap[[0,2,5]],2),round(info['ap'],3),info['kept'],info['disks'],flush=True)
                res.setdefault(step,[]).append(dict(head=head,method=desc,weight=weight,gaps=gap[:-1].tolist(),**info))
(O/'dpp/density.json').write_text(json.dumps(res))
