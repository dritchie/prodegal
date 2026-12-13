"""Search whole source-family rewrites. No per-image routing at inference."""
from itertools import product
import sys
import json

import numpy as np
from aesthetics import evaluate, REFERENCE
from prior_objective import FLOOR, WEIGHTS
from style_report import study, config, bank, jumps, metrics
from quality import make

# Keep the family groups fixed across both seed blocks.
GROUPS = [
    ('inkSurface', ['flame','deposition'], [0,581,582,583]),
    ('inkSurface', ['gabor','ridged','physarum'], [0,582,584]),
    ('inkSurface', ['radial','waves'], [0,583,584]),
    ('repeatPrint', ['gyroid'], [0,591,593,594,595]),
    ('repeatPrint', ['radial'], [0,591,593,594,595]),
]

def patches(route, offset):
    return [(source+5*offset, fields, key) for (key,fields,_),source in zip(GROUPS,route,strict=True) if source]

def save(first,route,title):
    for offset in [0,1]:
        base=577+offset
        tune=config(base)['tune'].copy()
        subsets=[]
        for source,fields,key in patches(route,offset):
            name='motif-'+key
            value=config(source)['tune'][name]
            tune.setdefault(name,{}).update(dict.fromkeys(fields,value))
            subsets.append([source,fields])
        make(first+offset,base,title+(' · replication' if offset else ''),
             detailBase=base,subsets=subsets,tune=tune)

def screen(offset):
    base=577+offset
    reference=study(base)
    long=metrics(study(226+offset))
    original=metrics(reference)
    style=evaluate(reference)
    banks={0:{}}
    for _,_,options in GROUPS:
        for i in options[1:]:
            if i not in banks:
                banks[i]=bank(i+5*offset)
    pool=reference.copy()
    substitutions={}
    for j,(_,fields,options) in enumerate(GROUPS):
        for i in options:
            change=[]
            for index,r in enumerate(reference):
                if r['choices']['field'] in fields and r['seed'] in banks[i]:
                    change.append((index,len(pool)))
                    pool.append(banks[i][r['seed']])
            substitutions[j,i]=change
    w=evaluate(pool)
    score=np.array([r['artclip'] for r in pool])
    nodes=np.array([r['nodes'] for r in pool])
    results={}
    for route in product(*(group[2] for group in GROUPS)):
        idx=np.arange(len(reference))
        for j,i in enumerate(route):
            for k,v in substitutions[j,i]:
                assert idx[k]==k
                idx[k]=v
        raw=score[idx].mean()
        if raw<original['score']-.2:continue
        z=w['adjusted'][idx]
        weights=w['membership'][idx]
        share=weights.mean(0)
        leaders=weights[np.argsort(-z,kind='stable')[:len(idx)//5]].mean(0)
        if share[0]>=style['share'][0]-.02 or leaders[0]>style['leaders'][0]+.01:continue
        m=metrics([pool[k] for k in idx])
        retention={k:m[k]/original[k] for k in WEIGHTS}
        if min(min(retention.values()),min(m[k]/long[k] for k in WEIGHTS))<FLOOR:continue
        def entropy(v):return -v@np.log(v)/np.log(len(v))
        balance=(entropy(share)+entropy(leaders))/2
        size=129+jumps(base)
        extra=len({k for _,_,k in patches(route,offset)})
        gain=(z.mean()-style['adjusted'].mean())*SCALE+3*(balance-style['balance'])
        gain+=sum(v*(retention[k]-1) for k,v in WEIGHTS.items())
        gain-=2*max(0,np.log2(nodes[idx].mean()/original['nodes']))+np.log2((size+extra)/size)
        if gain>0:results[route]=(gain,raw,share[0],leaders[0])
    return results

SCALE=json.loads(REFERENCE.read_text())['scale']
if __name__=='__main__' and '--save' not in sys.argv:
    a,b=screen(0),screen(1)
    both=a.keys()&b.keys()
    print(len(a),len(b),len(both))
    for route in sorted(both,key=lambda r:a[r][0]+b[r][0],reverse=True)[:12]:
        print(route,np.round(a[route],3),np.round(b[route],3))

# The two finalists trade off quality and representation differently.
if __name__=='__main__' and '--save' in sys.argv:
    save(601,(581,582,584,0,0),'Wash, stepped pigment and fine strokes')
    save(603,(581,582,0,594,591),'Wash, stepped pigment, rays and paper')
