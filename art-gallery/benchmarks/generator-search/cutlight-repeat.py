"""Assess reuse in rendered matched positions before deciding on adoption."""
import importlib.util
import numpy as np
from pathlib import Path
from collections import Counter
spec=importlib.util.spec_from_file_location('base',Path(__file__).with_name('penumbra-summary.py'))
p=importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
r=p.r
p.geometry('cutlightNew')
p.vote('cutlight')
for group in ('cutlightOld','cutlightNew'):
    p.appearance(group)
    fields=p.e.features(group)
    line=[p.read(r/group/f'{i:02}.json')['lineage'] for i in range(64)]
    same=p.e.similarities(fields)
    pairs=sorted([(float(same[i,j]),i,j) for i in range(64) for j in range(i)],reverse=True)[:24]
    for pos in (0,-1):
        keys=[x['parents'][pos] for x in line]
        print(group,'source position',pos,'distinct',len(set(keys)),'same in closest',sum(keys[i]==keys[j] for _,i,j in pairs))
        print([(s,[i for i,x in enumerate(keys) if x==s]) for s,n in Counter(keys).most_common(5) if n>1])
    # Compare to all but the outgoing facet on each of three fixed reference pages.
    others=[]
    for page in range(3):
        name='best-1730-'+str(page)
        saved=p.e.features(name)
        meta=[p.read(r/name/f'{i:02}.json')['lineage'] for i in range(64)]
        used=[i for i,t in enumerate(meta) if (t.get('experiment'),t.get('mode'))!=('facets','light')]
        assert len(used)==63
        matrix=p.e.similarities(np.concatenate([fields,saved[used]]))
        others.extend(matrix[:64,64:].max(1))
    print(group,'median resemblance to the 63 other positions',round(float(np.median(others)),4))
# Previous live ratings are descriptive only and are not shown to critics.
keys=[]
for k in range(1670,1716):
    d=r/str(k)
    review=p.read(d/'review.json')
    for i in range(64):
        t=p.read(d/f'{i:02}.json')['lineage']
        if (t.get('experiment'),t.get('mode'))==('facets','light'):
            keys.append((i in review['strong'],i in review['novel']))
print('Previous lighted facets, strong and novel',len(keys),np.sum(keys,axis=0))
