from rejection6 import *
out=Path('models163')
data={}
for run in range(3):
    seed=np.random.default_rng(340+run)
    for val,no in zip(np.array_split(seed.permutation(len(train6)),5),np.array_split(seed.permutation(len(bad)),5)):
        def split(rows,idx):
            return [r for j,r in enumerate(rows) if j not in idx],[rows[j] for j in idx]
        good,va=split(train6,val)
        negtr,vn=split(bad,no)
        for name,x,reg in [('SigLIP',norm(np.load(d/'SigLIP2.npy')[:,0].astype(float)),1.),('TIPS',norm(np.load(d/'TIPS.npy')[:,2].astype(float)),.1)]:
            for method in ('BT','all','winner','binary','set'):
                for weight in ([0] if method=='BT' else [.1,.5]):
                    key=f'{name}-{method}-{weight}'
                    y,_=train_head(x,reg,good,negtr,method,weight)
                    data.setdefault(key,[]).append(check(y,va,vn)[:3])
    print(run,flush=True)
cv={k:np.mean(v,0).tolist() for k,v in data.items()}
for k,v in cv.items():print(k,np.round(v,4))
(out/'cv.json').write_text(json.dumps(cv))
