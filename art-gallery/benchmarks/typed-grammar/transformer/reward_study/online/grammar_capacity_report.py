from grammar_robust import D,ids
from grammar_eval import metrics,intervals
import numpy as np,json
p=D.parent/'grammar_capacity2'
out=D.parents[5]/'dist/graph-training/rloo/keeper-e10'
a,b=[np.load(D.parent/k/'labels.npz') for k in ('grammar_active','grammar_active2')]
ref=np.load(D.parent/'grammar_active2/results.npz')
folds=range(1,5)
def read(tag,j):
    return np.load(p/f'{tag}-{j}.npz')
def concat(tag,key):
    return np.concatenate([read(tag,j)[key] for j in folds],axis=-1)
uniform=concat('linear','uniform')
truth=concat('linear','y')[uniform]
assert len(truth)==9725 and truth.sum()==565
def loss(z):
    z=z[...,uniform].astype(float)
    return (np.logaddexp(0,z)-truth*z).mean(-1)
def avg(tag):
    return concat(tag,'s').astype(float).mean(0)
def final(tag):
    return read(tag,0)['s'].astype(float).mean(0)
te=read('linear',0)
target=te['ix']
np.testing.assert_array_equal(target,ref['target'])
fam=np.r_[a['oldfam'],a['fam'],b['fam']][target]
ids=np.r_[ids,a['ids'],b['ids']][target]
base=te['s']
models={'Linear':base}
settings={'Linear':['L2 0.05',float(loss(concat('linear','s')))]}
for k in (2,4):
    candidates=[]
    for i in range(12):
        tag=f'combo_moe{i}'
        count,r,g=read(tag,1)['config']
        route=np.mean([read(tag,j)['routing'] for j in folds])
        if count==k and route>.05:
            candidates.append((float(loss(avg(tag))),tag,f'expert L2 {r:g}, gate {g:g}'))
    score,tag,description=min(candidates)
    name=f'{k} experts'
    models[name]=final(tag)
    settings[name]=[description,score]
for width in (32,128):
    tag=f'mlp{width}'
    curve=loss(avg(tag))
    i=curve.argmin()
    name=f'MLP {width}'
    models[name]=final(tag)[i]
    settings[name]=[f'epoch {i+1}',float(curve[i])]
print(settings)
res=dict(settings=settings,sets={})
for label,mask in [('Pooled',target>=0),('Initial',target<12088),('Round 1',(target>=12088)&(target<17088)),('Round 2',target>=17088),('Unseen',ref['unseen'])]:
    t=te['y'][mask]
    sparse=ref['support'][mask]<=1
    rows={}
    ranks=[]
    for name,z in models.items():
        m=metrics(z[mask],t,sparse)
        if label=='Pooled' and name!='Linear':
            m['ci']=intervals(mask,t,fam,dict(Original=base,Combined=z))
        rows[name]=m
        ranks.append(((z[mask].argsort().argsort()+.5)/len(t)).round(5))
        print(label,name,*[round(m[k],4) for k in ['ap','loss','low','miss','sparse','top']],m.get('ci',''))
    res['sets'][label]=dict(models=rows,images=[dict(id=int(i),rank=r.tolist(),keep=bool(y),rare=bool(q)) for i,r,y,q in zip(ids[mask],np.stack(ranks,1),t,sparse)])
(out/'grammar-capacity.json').write_text(json.dumps(res,allow_nan=False))
