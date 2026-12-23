"""Fixed-size determinant replay. Same ballots, plots and contexts as dpp_pressure."""
from dpp_pressure import D,O,k,np,json,pool
def run():
    k.dinodata={}
    for name in ['dino','dino1250']:
        z=np.load(D/f'dpp/{name}.npz')
        k.dinodata.update(zip(z['keys'],zip(z['hashes'],z['x'][:,1])))
    result={}
    mean=pool(1000,False)[0].mean(0)
    for s in [1250,1000,2500]:
        X,d,q,r=pool(s,False);Y,h,p,b=pool(s,True)
        assert not set(i['digest'] for i in r)&set(i['digest'] for i in b)
        y=np.array([i['vote'][1]=='Kept' for i in b],int)
        mixes=[0,.05,.1,.15,.2,.25]+([.5,.75] if s==2500 else [])
        rng=np.random.default_rng(s)
        sets=[]
        for _ in range(48):
            a,c=rng.permutation(np.flatnonzero(d)),rng.permutation(np.flatnonzero(~d))
            sets.append([np.r_[a[:round(127*f)],c[:127-round(127*f)]] for f in mixes]+[rng.choice(len(X),127,replace=False)])
        for centered in (True,False):
            A,B=(k.norm(X-mean),k.norm(Y-mean)) if centered else (X,Y)
            gram=A@A.T;cross=B@A.T
            for rho in [.5,.9,.99]:
                vals=[]
                for batch in sets:
                    m=[]
                    for ix in batch:
                        inv=np.linalg.inv((1-rho)*np.eye(len(ix))+rho*gram[np.ix_(ix,ix)])
                        c=cross[:,ix]*rho
                        m.append(np.log1p(-((c@inv)*c).sum(1)))
                    vals.append(m)
                novelty=np.array(vals)
                for head in p:
                    if head!='R0 linear' and s==1000:continue
                    for beta in [.025,.05,.1,.2,.4,1]:
                        scores=novelty+beta*np.log1p(p[head]/.1)
                        gap=(scores[:,:,h].mean(2)-scores[:,:,~h].mean(2)).mean(0)/scores.std(2).mean(0)
                        mu=scores[:,-1].mean(0)
                        info=k.summary(y,mu,h)
                        print(s,centered,rho,head.split()[0],beta,np.round(gap[[0,2,5]],2),round(info['ap'],3),info['kept'],info['disks'],flush=True)
                        result.setdefault(s,[]).append(dict(centered=centered,rho=rho,head=head,beta=beta,mix=mixes,gaps=gap[:-1].tolist(),**info))
    (O/'dpp/kernels.json').write_text(json.dumps(result))
if __name__=='__main__':run()
