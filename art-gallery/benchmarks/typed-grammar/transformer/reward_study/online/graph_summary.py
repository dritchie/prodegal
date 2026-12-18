"""Compare five pair margins per quartet, resampling whole quartets."""
import json
from pathlib import Path
import numpy as np
d=Path('online/feedback')
root=Path('../../../../dist/graph-training/rloo')
report=json.loads((d/'report.json').read_text())
studies=[s for s in report['studies'] if s['step']>=775]
assert studies[-1]['study']=='adaptive1525'
n=studies[-1]['updated']['sets']
scores=np.load(d/'graph-margins.npz')
assert len(scores.files)==66
loss=lambda m:np.logaddexp(0,-m).mean(1)
def summarize(m,b):
    delta=loss(m)-loss(b)
    rng=np.random.default_rng(2511)
    ci=np.quantile(delta[rng.integers(len(m),size=(10000,len(m)))].mean(1),[.025,.975])
    return dict(sets=len(m),loss=float(loss(m).mean()),delta=float(delta.mean()),ci=ci.tolist(),
                correct=int((m>0).sum()),favorites=int((m[:,:3]>0).all(1).sum()))
rows=[]
for k in scores.files:
    name,share,reg=k.split('|')
    m=scores[k]
    assert len(m)==sum(s['updated']['sets'] for s in studies)
    b=scores['TIPS|0|'+reg]
    rows.append(dict(name=name,share=float(share),reg=float(reg),previous=summarize(m[:-n],b[:-n]),
                     adaptive=summarize(m[-n:],b[-n:]),combined=summarize(m,b)))
for reg in [1,.25]:
    for kind in ['TIPS','Layer','Operation']:
        r=min((r for r in rows if r['reg']==reg and r['name'].startswith(kind)),key=lambda r:r['previous']['loss'])
        print(r)
(root/'graph-comparison.json').write_text(json.dumps(dict(rankings=report['rankings'],rows=rows)))
