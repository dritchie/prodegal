"""Reproduce the comparisons in Joints and light from local native studies."""
import json
from pathlib import Path
from collections import Counter, defaultdict
from statistics import median

runs=Path('../../dist/atelier/runs')
measurements=Path('favorite-study/20270101')

def read(file):
    if (runs/'STOP').exists():
        raise SystemExit(2)
    return json.loads(file.read_text())

def profiles(keys):
    def rows(kind):
        return [v for key in keys for v in read(measurements/kind/f'{key}.json')]
    detail,shadow=rows('scales'),rows('shadows')
    assert len(detail)==len(shadow)
    print(keys,len(detail),'fine, shadow',round(median(sum(v['fractions'][:2]) for v in detail),5),
          round(median(v['share'] for v in shadow),5))

def donors(dirs):
    used=defaultdict(list)
    for key in dirs:
        for i in range(64):
            graph=read(runs/key/f'{i:02}.json')
            for ref in graph['lineage'].get('signals',[]):
                used[ref['id']].append((key,i))
    print(dirs,'donors',len(used),'of',sum(map(len,used.values())),Counter(map(len,used.values())))
    if len(dirs)==1:
        print('Most frequent',sorted(used.items(),key=lambda item:-len(item[1]))[:3])

def breakdown(name):
    folder=runs/name
    votes,pairs=read(folder/'votes.json'),read(folder/'pairs.json')
    groups=defaultdict(list)
    for i in range(64):
        model=read(runs/(name+'New')/f'{i:02}.json')['lineage']['model']
        groups[model.get('kind',model.get('mode'))].append(i)
    for key,ids in groups.items():
        for old in (True,False):
            def tag(i):
                left=pairs[i]['first']
                return left if old else ('A' if left=='B' else 'B')
            wins=[i for i in ids if all(v['choices'][i]==tag(i) for v in votes)]
            def both(stat):
                return [i for i in ids if all(f'{i:02}'+tag(i) in v[stat] for v in votes)]
            print(key,'incumbent' if old else 'trial',len(ids),'won',len(wins),'strong',both('strong'),'novel',both('novel'))

def pages(v):
    keys=[f'best-{v}-{i+(12 if v==1640 else 0)}' for i in range(3)]
    donors(keys)
    profiles(keys if v==1640 else ['1670'])
    totals=Counter()
    for j,key in enumerate(keys):
        whole=read(runs/key/'review.json')
        mixed=read(runs/'comparison-1670'/str(j)/'mixed-review.json')['results'][key]
        for tag,votes in [('page',whole),('shuffle',mixed)]:
            for label in ['strong','novel']:
                totals[tag+' '+label]+=len(votes[label])
        totals['shared discoveries']+=len(set(whole['novel']) & set(mixed['novel']))
    print(v,dict(totals))

for key in ('saved','gallery','rl','inlayJoint','muntinCut','briarAcross','briarAlong','casementOld','casementNew'):
    profiles([key])
for name in ('casementOld','casementNew'):
    donors([name])
breakdown('casement')
for v in (1640,1670):
    pages(v)
