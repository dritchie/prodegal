"""Evaluate frozen Study 04 predictions, leaving both the models and exports unchanged."""
from pathlib import Path
import json,os
import numpy as np

root=Path(__file__).resolve().parents[4]/'dist/graph-training/rloo'
def read(path):
    return json.loads(path.read_text())
folder=Path(os.environ.get('VOTES',Path.home()/'Downloads'))
d=read(folder/'artwork-review-v4-28.json')
v=d['votes']
m=read(root/'study-v4.json')
p=read(root/'study04/predictions.json')
assert d['study']=='prodegal-best-worst-v4' and len(v)==len(m)==len(p)==28
models=['raw','linear','nonlinear','lora']
report=[]
for i,(r,g) in enumerate(zip(v,m),1):
    assert r['group']==i and r['images']==g['images'] and r['family']==g['family']
    h=p[g['family']]
    keys=[k.split('/')[-1] for k in r['images']]
    assert len(set(keys))==4 and set(keys)==set(h['scores'])
    def order(o):
        return [o.index(t)+1 for t in keys]
    ranks=[order(sorted(keys,key=lambda k:-h['scores'][k][model])) for model in models]
    judges=[order(j) for j in h['judges']]
    row=dict(group=i,kind=h['selection'],images=keys,reason=r['reason'],ranks=ranks,judges=judges)
    if r['reason']:
        assert r['best']==r['worst']==None
    else:
        a,b=[r['images'].index(r[k]) for k in ['best','worst']]
        assert a!=b
        edges=[(a,j) for j in range(4) if j!=a]+[(j,b) for j in range(4) if j not in (a,b)]
        row.update(best=a,worst=b,pairs=[sum(o[u]<o[t] for u,t in edges) for o in ranks])
        if judges:
            row['panel']=sum(sum(j[u]<j[t] for j in judges)>=2 for u,t in edges)
    report.append(row)
ranked=[r for r in report if 'pairs' in r]
points=np.array([r['pairs'] for r in ranked])/5
for j,name in enumerate(models):
    diff=points[:,j]-points[:,0]
    print(name,points[:,j].mean(),np.percentile(np.random.default_rng(123).choice(diff,(50000,len(diff))).mean(1),[2.5,97.5]))
(root/'study04/results.json').write_text(json.dumps(report))
