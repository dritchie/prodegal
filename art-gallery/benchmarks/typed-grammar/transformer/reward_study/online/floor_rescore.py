"""Rescore fixed independent renders, leaving original predictions intact."""
from keeper_versions import np,d,root,out,read,save,evaluate,predict,sigmoid
heads={}
hold={}
z=np.load(root/'floor-3620/holdout.npz')
for s in (1750,3620):
    base=root/f'floor-{s}'
    a=dict(np.load(base/'linear.npz'))
    b=dict(np.load(base/'model.npz'))
    heads[f'{s} linear']=lambda x,a=a:x@a['weight']+a['bias']
    heads[f'{s} MoE']=lambda x,b=b:predict(x,b)[0]
    h=np.load(base/'holdout.npz')
    for k in ('x','y'):np.testing.assert_array_equal(z[k],h[k])
    # Sorting all wirings can shift family IDs when new graphs enter the pool.
    np.testing.assert_array_equal(np.unique(z['family'],return_inverse=True)[1],np.unique(h['family'],return_inverse=True)[1])
for name,f in heads.items():
    hold[name]=evaluate(z['y'].astype(float),f(z['x']))
    print(name,hold[name])
samples={}
agreement={}
for s in [0,1000,*range(1250,3501,250),3620]:
    folder='eval1000' if not s else 'audit1000' if s==1000 else f'floor-audit{s}'
    paths=[d/folder/(f'features-{s+i}.npz' if s else f'0-{i}.npz') for i in range(3)]
    x=np.vstack([np.load(p)['tips'] for p in paths]).astype(float)
    label=str(s) if s else 'Epoch 10'
    scores=np.stack([sigmoid(f(x)) for f in heads.values()])
    samples[label]=scores
    old,new=[np.argsort(np.argsort(v)) for v in scores[[1,3]]]
    agreement[label]=[float(np.corrcoef(old,new)[0,1]),int(np.sum((old>=len(x)-40)&(new>=len(x)-40)))]
    print(label,len(x),scores.mean(1))
    if s>=2000:np.testing.assert_allclose(scores[1].mean(),read(out/folder/'data.json')['groups']['all']['meanScore'],atol=1e-6)
rng=np.random.default_rng(3620)
def draws(v):
    return v[:,rng.integers(v.shape[1],size=(5000,v.shape[1]))].mean(2)
delta=draws(samples['3620'])-draws(samples['1750'])
ci=np.quantile(np.vstack([delta,delta[3]-delta[1]]),[.025,.975],axis=1).T
print(ci)
save(out/'floor-rescore3620.json',dict(agreement=agreement,hold=hold,interval=ci.tolist(),means={k:[v.shape[1],*v.mean(1).tolist()] for k,v in samples.items()}))
