"""Compare frozen settings on the reserved active ballot and the previous test split."""
from grammar_robust import D,y,ids,f
import json,numpy as np,sys
second='--round2' in sys.argv
if second:
    prev=np.load(D.parent/'grammar_active/labels.npz')
    ids=np.r_[ids,prev['ids']]
    y=np.r_[y,prev['y']]
d=D.parent/('grammar_active2' if second else 'grammar_active')
out=D.parents[5]/'dist/graph-training/rloo/keeper-e10'
a=np.load(d/'labels.npz')
r=np.load(d/'results.npz')
s=dict(r)
if (d/'ablate.npz').exists():s.update(np.load(d/'ablate.npz'))
target=r['target']
oldtest=np.flatnonzero(f==0)
if second:oldtest=np.r_[len(f)+np.flatnonzero(prev['source']=='test'),oldtest]
np.testing.assert_array_equal(target,np.r_[len(y)+np.flatnonzero(a['source']=='test'),oldtest])
labels=np.r_[y,a['y']][target]
fam=np.concatenate([a['oldfam']]+([prev['fam']] if second else [])+[a['fam']])[target]
names=['Original','Random','Targeted','Combined']
from grammar_eval import metrics,intervals
res={}
fresh=target>=len(y)
sets=[('Fresh',fresh),('Unseen',fresh&r['unseen']),('Previous',target<len(f))]
if second:sets.extend([('Round1',(target>=len(f))&~fresh),('Pooled',np.ones(len(target),bool))])
for label,mask in sets:
    t=labels[mask];rare=r['support'][mask]<=1
    result=dict(n=len(t),kept=int(t.sum()),sparse=int(t[rare].sum()),ci=intervals(mask,t,fam,s),models={},images=[])
    for k in names+(['Initial'] if second else [])+['random','neighbor','disagree','targeted']+[k for k in s if k.startswith(('without_','budget_'))]:
        values=[metrics(z[mask],t,rare) for z in np.atleast_2d(s[k])]
        result['models'][k]={key:float(np.mean([m[key] for m in values])) for key in values[0]}
    ranks=np.stack([(s[k][mask].argsort().argsort()+.5)/len(t) for k in names])
    for i,j in enumerate(target[mask]):
        result['images'].append(dict(id=int(np.r_[ids,a['ids']][j]),keep=bool(t[i]),rare=bool(rare[i]),rank=ranks[:,i].round(5).tolist()))
    res[label]=result
    print(label,result['n'],result['kept'],result['sparse'],result['ci'])
    for k,v in result['models'].items():
        if label=='Fresh' or k in ('Initial','Original','Combined'):print(k,*[round(n,4) for n in v.values()])
res['yield']={k:int(a['y'][a['source']==k].sum()) for k in np.unique(a['source'])}
(out/('grammar-active2-results.json' if second else 'grammar-active-results.json')).write_text(json.dumps(res,allow_nan=False))
