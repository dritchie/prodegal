"""Recount blind votes and compare repeated and unrelated silhouettes."""
import json,statistics
from pathlib import Path
root=Path('../../dist/atelier/runs')
private=Path('favorite-study/20270101')
def read(p):
    return json.loads(p.read_text())
for series,folders in [('readerLight',['readerLightOld','readerLightNew']),('soundings',['soundingsShore','soundingsTree']),('newCoast',['newCoastOld','newCoastNew'])]:
    r=root/series
    if not (r/'votes.json').exists():continue
    pairs,votes=read(r/'pairs.json'),read(r/'votes.json')
    meta=[read(root/folders[1]/f'{j:02}.json')['lineage'] for j in range(64)]
    groups={'all':list(range(64))}
    if series=='soundings':
        for k in ['single','several','scattered']:
            groups[k]=[i for i,m in enumerate(meta) if ('single' if m['plan']['components']==1 else 'several' if m['plan']['components']<=5 else 'scattered')==k]
    if series=='readerLight':
        groups['archived']=list(range(52,64))
    for name,indices in groups.items():
        if not indices:continue
        print(series,name,len(indices))
        for side,folder in enumerate(folders):
            letters=[('AB'[int(v['first']=='A')] if side else v['first']) for v in pairs]
            choices=[i for i in indices if all(v['choices'][i]==letters[i] for v in votes)]
            strong,novel=([i for i in indices if all(f'{i:02}'+letters[i] in v[key] for v in votes)] for key in ['strong','novel'])
            print(folder,'wins',len(choices),'strong',len(strong),'discovery',len(novel),novel,'points',len(strong)+len(novel))
            if name=='all' and (private/'shadows'/f'{folder}.json').exists():
                values=read(private/'shadows'/f'{folder}.json')
                colors=[read(private/'color-scale'/folder/f'{i}.json') for i in indices]
                print('two hues',*[sum(t[key]>=.05 for t in colors) for key in ('pixel','block')],'dark',round(statistics.median(q['spread'] for q in values),4))

import numpy as np,importlib.util
module=importlib.util.spec_from_file_location('spatial_echo',Path(__file__).with_name('spatial-echo.py'))
echo=importlib.util.module_from_spec(module)
module.loader.exec_module(echo)
for name in ['soundingsShore','soundingsTree']:
    sim=echo.similarities(echo.features(name))
    repeat=sim[::2,1::2].diagonal().copy()
    print(name,'median paired',round(float(np.median(repeat)),4),'top',sorted([(float(v),i*2) for i,v in enumerate(repeat)],reverse=True)[:3])
    n=np.arange(64)
    sim[n,n^1]=0
    np.fill_diagonal(sim,0)
    print('closest other subject',round(float(np.median(sim.max(1))),4))
