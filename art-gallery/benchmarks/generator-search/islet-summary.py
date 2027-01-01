"""Recount blind votes and separate the shared pen choices."""
import json,statistics
from pathlib import Path
root=Path('../../dist/atelier/runs')
private=Path('favorite-study/20270101')
def read(p):
    return json.loads(p.read_text())
for series,folders in [('stipple',['stippleDry','stippleWet']),('islets',['isletAlone','isletJoint']),('harbor',['harborOld','harborNew'])]:
    r=root/series
    if not (r/'votes.json').exists():continue
    pairs,votes=read(r/'pairs.json'),read(r/'votes.json')
    meta=[read(root/folders[1]/f'{j:02}.json')['lineage'] for j in range(64)]
    groups={'all':list(range(64))}
    if series=='stipple':
        groups['tile']=list(range(16))
        groups['brush']=list(range(32,48))
    else:
        for k in ['outline','hatch','brush']:
            groups[k]=[i for i,g in enumerate(meta) if g['mode']==k]
        for k in ['simple','complex']:
            groups[k]=[i for i,g in enumerate(meta) if (g['both']['cuts']>g['single']['cuts']*1.5)==(k=='complex')]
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
