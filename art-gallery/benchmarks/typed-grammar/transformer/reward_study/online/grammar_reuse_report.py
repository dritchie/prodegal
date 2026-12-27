from pathlib import Path
import numpy as np,json
from dpp_reward import credit
d=Path('grammar_variance_cache')
out=Path('../../../../../dist/graph-training/rloo/keeper-e10')
res={}
res["warm"]=json.loads((d/"warm.json").read_text())
for p in ['clean_bf','clean_fp']:
    for B in [32,128]:
        trials=[json.load(open(path)) for path in sorted((d/p).glob(f'{B}-*.json'))]
        print(p,B,len(trials))
        if not trials:continue
        data={}
        for k in trials[0]:
            data[k]=[]
            for j in range(4):
                rows=[r[k][j] for r in trials]
                entry={key:float(np.mean([row[name][key] for row in rows])) for name in ['test'] for key in rows[0][name]}
                entry['gain']=float(np.mean([row['train']['objective'] for row in rows]))
                entry['wins']=sum(r['test']['objective']>0 for r in rows)
                entry['share']=float(np.mean([r['norms'][0]**2/sum(v**2 for v in r['norms']) for r in rows]))
                data[k].append(entry)
                if k=='global' or j==3:
                    print(k,j+1,*[round(entry[key],6) for key in ('gain','objective','ess','kl','share','wins')])
        res[p+str(B)]=data
assert all(len(list((d/p).glob(f'{b}-*.json')))==256//b for b in [32,128] for p in ['clean_fp','clean_bf'])
a=np.load(d/'scores.npz')
din=np.load(d/'dinov2.npz')
cf=[np.load(d/f'cf{i}.npz') for i in range(0,256,8)]
ids,q,x,diff=[np.concatenate([a[k] for a in cf]) for k in ('ids','q','feat','diff')]
np.testing.assert_array_equal(ids,np.arange(256))
assert din['revision'].item()=='f9e44c814b77203eaa57a6bdbbd535f21ede1415'
delta=[]
for start in (0,128):
    ix=np.arange(start,start+128)
    kw=dict(scale=4.,center=din['center'])
    base=credit(a['q'][ix],din['x'][ix],a['nodes'][ix],**kw)[0]
    for j,i in enumerate(ix):
        tmp=din['x'][ix];tmp[j]=x[i]
        prob=a['q'][ix];prob[j]=q[i]
        delta.append(credit(prob,tmp,a['nodes'][ix],**kw)[0][j]-base[j])
res['cf']=dict(diff=diff.tolist(),dq=(q-a['q']).tolist(),delta=delta)
for z in (diff,abs(q-a['q']),np.abs(delta)):
    print(sum(z==0),np.quantile(z,[.25,.5,.75,.9,.99]),sum(z>.01))
(out/'grammar-reuse.json').write_text(json.dumps(res,allow_nan=False))
