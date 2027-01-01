"""Compare the two related constructions that would actually be seen together."""
import importlib.util,json
import numpy as np
spec=importlib.util.spec_from_file_location('spatial_echo','spatial-echo.py')
e=importlib.util.module_from_spec(spec)
spec.loader.exec_module(e)
for i in range(64):
    e.stop()
    p=json.loads((e.root/'riverbedOther'/f'{i:02}.json').read_text())['lineage']
    trial=json.loads((e.root/'riverbed'/f'key-{i}.json').read_text())
    assert p['experiment']=='tension' and p['control']['key']==trial['key']
    assert p['control']['index']!=trial['position']
folder=e.root/'riverbedTrio'
pairs=json.loads((folder/'pairs.json').read_text())
assert sorted(p['position'] for p in pairs)==list(range(64))
other=e.features('riverbedOther')
for k,name in enumerate(['riverbedOld','riverbedNew']):
    scores=e.similarities(np.concatenate([other,e.features(name)])).diagonal(offset=64)
    assert scores.shape==(64,)
    print(name,'median',round(float(np.median(scores)),4),
          'closest',sorted([(round(float(d),4),i) for i,d in enumerate(scores)],reverse=True)[:8])
    if not (folder/'votes.json').exists():continue
    votes=json.loads((folder/'votes.json').read_text())
    assert len(votes)==2 and all(len(v['choices'])==64 and set(v['novel'])<=set(v['strong']) for v in votes)
    sides=[p['first'] if k==0 else ('B' if p['first']=='A' else 'A') for p in pairs]
    points=[0,0]
    for test in ['choices','strong','novel']:
        def hit(v,i):
            return (v['choices'][i]==sides[i] if test=='choices' else f'{i:02}'+sides[i] in v[test])
        shared=sorted(p['position'] for i,p in enumerate(pairs) if all(hit(v,i) for v in votes))
        counts=[sum(hit(v,i) for i in range(64)) for v in votes]
        print(test,counts,len(shared),shared)
        if test!='choices':points=[x+y for x,y in zip(points,counts)]
    print('points',points)
