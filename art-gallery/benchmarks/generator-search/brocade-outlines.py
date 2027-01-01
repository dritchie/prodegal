"""Diagnose repeat silhouettes under rotations and reflections, separately
from source ID reuse. No influence on construction, scoring or selection."""
import json
from pathlib import Path
from collections import Counter
import numpy as np
r=Path('../../dist/atelier/runs')
def stop():
    if (r/'STOP').exists():raise SystemExit(2)
def read(path):
    stop()
    return json.loads(path.read_text())
indices={(s['id'],s['j']):i for i,s in enumerate(read(r/'references/signals.json'))}
def summary(folder):
    records=[read(r/folder/f'{i:02}.json') for i in range(64)]
    sources=[]
    fields=[]
    forms=[]
    for g in records:
        s=g['lineage']['signals'][1]
        sources.append(s['id'])
        i=indices[s['id'],s['j']]
        values=read(r/f'references/scalars-v2/{i}.json')
        assert s['id']==values['id'] and s['j']==values['j']
        mask=g['images'][2]['mask']
        forms.append(mask['a']['op'])
        fields.append(np.asarray(values['layout']).reshape(60,60)>mask['amount'])
    stack=np.asarray(fields,dtype=np.float32)
    def linear(a):
        return a.reshape(len(stack),-1)
    n=linear(stack).sum(1)
    joint=np.maximum.reduce([linear(stack)@linear(np.rot90(side,t,axes=(1,2))).T
        for side in [stack,stack[:,:,::-1]] for t in range(4)])
    similarity=joint/(n[:,None]+n[None,:]-joint)
    np.fill_diagonal(similarity,0)
    repeats=[(j,i) for i,j in zip(*np.where(np.tril(similarity,-1)>=.85))]
    print(folder,'sources',len(set(sources)),'median nearest intersection over union',round(float(np.median(similarity.max(1))),4))
    print('pairs at least .85',len(repeats),'same source',sum(sources[i]==sources[j] for i,j in repeats))
    print('across sources',Counter(tuple(sorted((forms[i],forms[j]))) for i,j in repeats if sources[i]!=sources[j]))
    print('reaction openings',[i for i,f in enumerate(forms) if f=='reaction'])
    print('similar',sorted([(round(float(similarity[i,j]),3),i,j) for i,j in repeats if sources[i]!=sources[j]],reverse=True)[:10])
    if folder=='palisadeNew':
        for i,j in [(44,59),(51,59),(3,4),(44,52)]:
            print(i,j,forms[i],forms[j],sources[i],sources[j],float(similarity[i,j]))
for f in ['damaskOpen','palisadeNew']:summary(f)
