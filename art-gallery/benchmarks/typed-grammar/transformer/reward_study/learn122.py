"""Run with the refit85 workspace and original POOL. Held-out votes are evaluation only."""
from refit import *
from compare import sig,fitlinear,nonlinear,metrics
import score_five as five
z=np.load('models85/study05/features.npz')
assert list(z['ids'])==[r['id'] for g in five.groups for r in g['rows']]
X=np.vstack([sig,z['x']])
keys.extend(k for g in five.groups for k in g['images'])
assert len(set(keys))==len(X)
def v5(part):
    return [five.votes[g['i']-1] for g in part if not g['reason']]
train122=combined+v5(five.train)
evals=[test,v5(five.test)]
neg=[[r for r in ind if r['split']==s and r['reason']=='reject']+
     [five.votes[g['i']-1] for g in part if g['reason']=='reject'] for s,part in [('train',five.train),('test',five.test)]]
assert len(train122)==122 and list(map(len,neg))==[33,20]
def ids(rows):return np.array(indices(rows)).ravel()
assert not set(ids(train122+neg[0]))&set(ids(sum(evals,[])+neg[1]))
def fit_heads(rows):
    edges=np.array(pairidx(rows))
    h=X[ids(rows)]
    mu=h.mean(0)
    scale=np.linalg.norm(h-mu,axis=1).mean()
    params=dict(mu=mu,scale=scale)
    y=np.stack([fitlinear(X,edges,save=params),nonlinear((X-mu)/scale,edges,save=params)])
    return y,params
def auc(y,good,bad):
    a=y[indices(good)].max(1)
    b=y[indices(bad)].max(1)
    return float((a[:,None]>b).mean())
def evaluate(y):
    rows=sum(evals,[])
    h=metrics(rows,y)
    return dict(pairs=[round(metrics(e,y)[:,0].sum()*5) for e in evals],best=int(h[:,2].sum()),worst=int(h[:,3].sum()),
       auc=auc(y,rows,neg[1]),auc5=auc(y,evals[1],neg[1][6:]))
def screen(rows,bad):
    # Balanced logistic loss. Winner is a weak positive, every rejected image a negative.
    a=np.array([keys.index(r['best']) for r in rows])
    b=ids(bad)
    mu=(X[a].mean(0)+X[b].mean(0))/2
    h=X[np.r_[a,b]]-mu
    h[len(a):]*=-1
    wt=np.repeat([.5/len(a),.5/len(b)],[len(a),len(b)])
    w=np.zeros(X.shape[1])
    for _ in range(350):
        w+=4*(h.T@(wt/(1+np.exp(h@w)))-.003*w)
    return (X-mu)@w,w,mu
def main():
    import time
    out=Path('models122')
    out.mkdir(exist_ok=True)
    (out/'.gitignore').write_text('*\n')
    old,_=fit_heads(combined)
    prior=np.load('models85/scores.npz')
    for y,k,j in zip(old,['SigLIP linear','SigLIP nonlinear'],[1,2]):
        assert np.allclose(y[:len(sig)],prior[k],atol=1e-5)
        assert np.allclose(y[len(sig):],[r['s'][j] for g in five.groups for r in g['rows']],atol=1e-5)
    new,params=fit_heads(train122)
    gate,w,center=screen(train122,neg[0])
    loc=ids(train122)
    factor=new[:,loc].std(1)/gate[loc].std()
    np.savez(out/'heads.npz',**params,gate=w,center=center,factor=factor)
    result={}
    for title,ys in [('85',old),('122',new),('122 + weak',new+.25*factor[:,None]*gate),('122 + strong',new+factor[:,None]*gate)]:
        for name,y in zip(['Linear','Nonlinear'],ys):
            result[name+' '+title]=evaluate(y)
    result['Rejection head alone']=evaluate(gate)
    print(result,flush=True)
    curve={}
    for seed in range(12):
        rng=np.random.default_rng(429+seed)
        order=rng.permutation(122)
        for n in (16,32,62,85,105,122):
            a=[train122[i] for i in order[:n]]
            y=new if n==122 else fit_heads(a)[0]
            curve.setdefault(n,[]).append([metrics(sum(evals,[]),v)[:,0].mean() for v in y])
        print(seed,flush=True)
    for n,v in curve.items():print(n,np.mean(v,0),np.std(v,0))
    (out/'results.json').write_text(json.dumps(dict(result=result,curve=curve)))
if __name__=='__main__':main()
