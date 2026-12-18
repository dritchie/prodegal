from learn122 import *
rng=np.random.default_rng(306)
cv={}
for seed in range(3):
    for val in np.array_split(rng.permutation(122),5):
        rows=[r for i,r in enumerate(train122) if i not in val]
        valid=[train122[i] for i in val]
        h=X[ids(rows)]
        a=np.array(pairidx(rows))
        norm=(X-h.mean(0))/np.linalg.norm(h-h.mean(0),axis=1).mean()
        for step in [10,30,60,120,240]:
            y=nonlinear(norm,a,steps=step)
            e=np.array(pairidx(valid))
            cv.setdefault(step,[]).append([metrics(valid,y)[:,0].mean(),np.logaddexp(0,y[e[:,1]]-y[e[:,0]]).mean(),np.logaddexp(0,y[a[:,1]]-y[a[:,0]]).mean()])
        cv.setdefault('linear',[]).append([metrics(valid,fitlinear(X,a))[:,0].mean()])
old,_=fit_heads(combined)
new,_=fit_heads(train122)
a=np.array(pairidx(train122))
delta=X[a[:,0]]-X[a[:,1]]
w=np.load('models122/heads.npz')['linear']
print('gradient',np.linalg.norm(w-delta.T@(1/(1+np.exp(delta@w)))))
def boot(y,z):
    diff=metrics(sum(evals,[]),y)[:,0]-metrics(sum(evals,[]),z)[:,0]
    return np.percentile(rng.choice(diff,(20000,len(diff))).mean(1),[2.5,97.5]).tolist()
print(boot(new[0],old[0]),boot(new[0],new[1]))
out={k:np.mean(v,0).tolist() for k,v in cv.items()}
print(out)
Path('models122/duration.json').write_text(json.dumps(out))
h=X[ids(train122)]
mu=h.mean(0)
scale=np.linalg.norm(h-mu,axis=1).mean()
params=dict(mu=mu,scale=scale)
pred=nonlinear((X-mu)/scale,a,steps=30,save=params)
print(evaluate(pred))
np.savez('models122/early.npz',**params)
Path('models122/early.json').write_text(json.dumps(evaluate(pred)))
