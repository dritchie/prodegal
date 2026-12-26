"""Round 3 fixed-architecture comparison and acquisition checks."""
import numpy as np,json
from grammar_eval import metrics,intervals
from grammar_robust import D,ids,y,f
d=D.parent/'grammar_active3'
out=D.parents[5]/'dist/graph-training/rloo/keeper-e10'
a,b,c=[np.load(D.parent/k/'labels.npz') for k in ('grammar_active','grammar_active2','grammar_active3')]
ids=np.r_[ids,a['ids'],b['ids'],c['ids']]
assert len(set(ids))==len(ids)
truth=np.r_[y,a['y'],b['y'],c['y']]
family=np.r_[a['oldfam'],a['fam'],b['fam'],c['fam']]
hold=np.r_[f==0,a['source']=='test',b['source']=='test',c['source']=='test']
r=np.load(d/'results.npz')
budget=np.load(d/'budget.npz')
te=r['target']
np.testing.assert_array_equal(np.sort(te),np.flatnonzero(hold))
np.testing.assert_array_equal(r['unseen'],~np.isin(family[te],family[~hold]))
fam=family[te]
models={'R2 linear':r['Original'],'R2 experts':r['Old MoE'],'R3 linear':r['Combined'],'R3 experts':r['New MoE']}
res=dict(names=list(models),sets={},sources={})
for k in ('random','neighbor','disagree','high','test'):
    ix=c['source']==k
    res['sources'][k]=[int(ix.sum()),int(c['y'][ix].sum())]
fresh=te>=22088
for label,mask in [('Round 3',fresh),('Round 3 unseen',fresh&r['unseen']),('Pooled',te>=0),('Initial',te<12088),('Round 1',(te>=12088)&(te<17088)),('Round 2',(te>=17088)&(te<22088))]:
    t=truth[te[mask]]
    rare=r['support'][mask]<=1
    rows={};ranks=[];ci={}
    print(label,len(t),int(t.sum()),int(t[rare].sum()))
    for name,z in models.items():
        m=metrics(z[mask],t,rare)
        rows[name]=m
        ranks.append(((z[mask].argsort().argsort()+.5)/len(t)).round(5))
        print(name,*[round(m[k],4) for k in ['ap','loss','low','miss','sparse','top','expected']])
    if label in ('Round 3','Pooled'):
        for before,after in [(0,1),(0,2),(1,3),(2,3)]:
            pair=list(models.values())
            ci[str(before)+str(after)]=intervals(mask,t,fam,dict(Original=pair[before],Combined=pair[after]))
        print(ci)
    extras={}
    for k,z in [('Random',r['Random']),('Targeted',r['Targeted']),*budget.items()]:
        ms=[metrics(v[mask],t,rare) for v in np.atleast_2d(z)]
        extras[k]={key:float(np.mean([m[key] for m in ms])) for key in ms[0]}
    if label in ('Round 3','Pooled'):print({k:round(v['ap'],4) for k,v in extras.items()})
    res['sets'][label]=dict(models=rows,ci=ci,extra=extras,images=[dict(id=int(i),rank=rr.tolist(),keep=bool(yes),rare=bool(q)) for i,rr,yes,q in zip(ids[te[mask]],np.stack(ranks,1),t,rare)])
(out/'grammar-active3-results.json').write_text(json.dumps(res,allow_nan=False))
