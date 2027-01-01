"""Summarize changed tilings in the context of the unchanged one beside them."""
from pathlib import Path
import json, numpy as np, importlib.util
spec=importlib.util.spec_from_file_location('spatial_echo',Path(__file__).with_name('spatial-echo.py'))
echo=importlib.util.module_from_spec(spec)
spec.loader.exec_module(echo)
other=echo.features('palisadeOther')
folder=echo.root/'palisadeTrio'
pairs=json.loads((folder/'pairs.json').read_text())
assert sorted(p['position'] for p in pairs)==list(range(64))
for k,name in enumerate(['palisadeOld','palisadeNew']):
    scores=echo.similarities(np.concatenate([other,echo.features(name)]))[:64,64:].diagonal()
    top=[(int(j),round(float(scores[j]),3)) for j in np.argsort(-scores)[:5]]
    print(name,'median',round(float(np.median(scores)),4),'highest',top)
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
