"""Offline quality-dependent determinant replay on frozen ballots."""
from dpp_pressure import pool,D,O,k,np,json

def terms(q,beta,mode,arg):
    u=beta*np.log1p(q/.1)
    if mode=='Floor':
        residual=(1-arg)*np.exp(-u)
        return u,1-residual,residual*beta/(.1+q)
    if mode=='Fixed':return u,np.full_like(u,.9),0
    if mode=='Saturating':
        return u,.9*q/(q+arg),.9*arg/(q+arg)**2
    return u,-np.expm1(-arg*u),arg*np.exp(-arg*u)*beta/(.1+q)

def coverage(ix,H,gram,cross):
    assert len(ix)==127
    w=np.sqrt(H[ix])
    M=gram[np.ix_(ix,ix)]*w[:,None]*w
    np.fill_diagonal(M,1)
    v=cross[:,ix]*w
    return ((v@np.linalg.inv(M))*v).sum(1)

def run():
    k.dinodata={}
    for name in ['dino','dino1250']:
        z=np.load(D/f'dpp/{name}.npz')
        k.dinodata.update(zip(z['keys'],zip(z['hashes'],z['x'][:,1])))
    result={}
    mean=pool(1000,False)[0].mean(0)
    for s in [1000,2500,1250]:
        X,d,q,r=pool(s,False);Y,h,p,b=pool(s,True)
        assert not set(i['digest'] for i in r)&set(i['digest'] for i in b)
        y=np.array([i['vote'][1]=='Kept' for i in b],int)
        print(s,len(y),y.sum(),d.sum(),h.sum())
        raw=(X@X.T,Y@X.T)
        X,Y=k.norm(X-mean),k.norm(Y-mean)
        gram=X@X.T;cross=Y@X.T
        mixes=[0,.05,.1,.15,.2,.25]+([.5,.75] if s==2500 else [])
        rng=np.random.default_rng(s)
        sets=[]
        for _ in range(48):
            a,c=rng.permutation(np.flatnonzero(d)),rng.permutation(np.flatnonzero(~d))
            sets.append([np.r_[a[:round(127*f)],c[:127-round(127*f)]] for f in mixes]+[rng.choice(len(X),127,replace=False)])
        for head in q:
            if head!='R0 linear' and s==1000:continue
            P,Q=p[head],q[head]
            group=dict(rows=[[i['digest'],int(t),float(v),int(a)] for i,t,v,a in zip(b,y,P,h)],mix=mixes,tests=[])
            result[f'{s} · {head}']=group
            configs=[('Original',1,1)]+[(mode,a,beta) for beta in [.4,.2] for mode,args in [
                ('Fixed',[.9]),('Exp',[1,2,4,8,16,32]),('Saturating',[.001,.005,.01,.025,.05,.1])] for a in args]
            configs+=[('Exp',a,.4) for a in [1.5,1.75,2.25]]+[('Floor',a,.4) for a in [.5,.7,.8,.9]]
            for mode,arg,beta in configs:
                G,C=raw if mode=='Original' else (gram,cross)
                u,H,dh=terms(P,beta,mode,arg)
                A=terms(Q,beta,mode,arg)[1]
                c=np.array([[coverage(ix,A,G,C) for ix in batch] for batch in sets])
                vals=u+np.log1p(-H*c)
                # Exact check against the full block determinant for one candidate.
                ix=sets[0][0]
                w=np.sqrt(A[ix])
                M=G[np.ix_(ix,ix)]*w[:,None]*w
                np.fill_diagonal(M,1)
                v=C[0,ix]*w*np.sqrt(H[0])
                full=np.block([[M,v[:,None]],[v[None,:],np.ones((1,1))]])
                assert np.isclose(vals[0,0,0],u[0]+np.linalg.slogdet(full)[1]-np.linalg.slogdet(M)[1])
                gap=(vals[:,:,h].mean(2)-vals[:,:,~h].mean(2)).mean(0)/vals.std(2).mean(0)
                mu=vals[:,-1].mean(0)
                rev=(beta/(.1+P)-dh*c[:,-1]/(1-H*c[:,-1])<0).mean()
                top=P>=np.quantile(P,.75)
                def suppression(mask):
                    reduced=np.where(mask,0,A)
                    alt=np.array([coverage(batch[-1],reduced,G,C[top]) for batch in sets])
                    return float((u[top]+np.log1p(-H[top]*alt)-vals[:,-1,top]).mean())
                low=suppression(Q<=np.quantile(Q,.25))
                high=suppression(Q>=np.quantile(Q,.75))
                info=k.summary(y,mu,h)
                junk=int((P[mu.argsort()[-40:]]<np.quantile(P,.25)).sum())
                print(s,head,beta,mode,arg,*np.round([gap[2],gap[5],info['ap'],low/high,rev],3),info['kept'],junk,flush=True)
                group['tests'].append(dict(mode=mode,arg=arg,beta=beta,gaps=gap[:-1].tolist(),scores=mu.tolist(),
                    low=low,high=high,rev=float(rev),bottom=junk,**info))
    target=O/'dpp/coupling.json'
    target.write_text(json.dumps(result))

if __name__=="__main__":run()
