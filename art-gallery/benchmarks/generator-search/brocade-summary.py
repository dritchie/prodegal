"""Recount blind votes by method and the composition of the original wedge."""
import json,statistics
from pathlib import Path
root=Path('../../dist/atelier/runs')
private=Path('favorite-study/20270101')
def read(p):
    return json.loads(p.read_text())
for series,folders in [('brocade',['brocadeAll','brocadeCut']),('damask',['damaskTile','damaskOpen']),('selvedge',['selvedgeOld','selvedgeNew']),('palisade',['palisadeOld','palisadeNew'])]:
    r=root/series
    if not (r/'votes.json').exists():continue
    pairs,votes=read(r/'pairs.json'),read(r/'votes.json')
    meta=[read(root/folders[1]/f'{j:02}.json')['lineage'] for j in range(64)]
    groups={'all':list(range(64))}
    if series=='brocade':
        for tag in ('p4g','p3m1','p6m'):
            groups[tag]=[i for i,m in enumerate(meta) if m['mapping']['group']==tag]
    if series=='damask':
        for tag in [True,False]:
            groups['few cuts' if tag else 'many cuts']=[i for i,m in enumerate(meta) if (m['cut']['cuts']<=260)==tag]
    if series=='selvedge':
        groups['fallback']=[i for i,m in enumerate(meta) if m['deal']['row']>=2]
    for name,indices in groups.items():
        if not indices:continue
        print(series,name,len(indices))
        for side,folder in enumerate(folders):
            letters=[('AB'[int(v['first']=='A')] if side else v['first']) for v in pairs]
            choices=[i for i in indices if all(v['choices'][i]==letters[i] for v in votes)]
            strong,novel=([i for i in indices if all(f'{i:02}'+letters[i] in v[key] for v in votes)] for key in ['strong','novel'])
            print(folder,'wins',len(choices),'strong',len(strong),'discovery',len(novel),novel,'points',len(strong)+len(novel))
            if name=='all':
                for v in votes:
                    hits=[i for i in indices if v['choices'][i]==letters[i]]
                    st,ns=([i for i in indices if f'{i:02}'+letters[i] in v[k]] for k in ('strong','novel'))
                    print('critic',len(hits),'wins',len(st),'strong',len(ns),'new',len(st)+len(ns),'points')
            if name=='all' and (private/'shadows'/f'{folder}.json').exists():
                values=read(private/'shadows'/f'{folder}.json')
                colors=[read(private/'color-scale'/folder/f'{i}.json') for i in indices]
                print('two hues',*[sum(t[key]>=.05 for t in colors) for key in ('pixel','block')],'dark',round(statistics.median(q['spread'] for q in values),4))

                if (private/'spatial'/f'{folder}.json').exists():
                    layout=read(private/'spatial'/f'{folder}.json')
                    print('Closest median',layout['median'],'top',layout['pairs'][:3])
