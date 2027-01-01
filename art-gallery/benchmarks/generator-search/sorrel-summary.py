"""Summarize both blind reviews. Similarity locates cases for visual inspection."""
from collections import Counter
from statistics import median
from pathlib import Path
import importlib.util,json,sys
import numpy as np
spec=importlib.util.spec_from_file_location('review','penumbra-summary.py')
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
e=m.e
def review(study,names):
    m.vote(study)
    folder=m.r/study
    first=[q['first'] for q in m.read(folder/'pairs.json')]
    votes=m.read(folder/'votes.json')
    old,new=[],[]
    for k,name in enumerate(names):
        label=[q if not k else ('B' if q=='A' else 'A') for q in first]
        graphs=[m.read(m.r/name/f'{i:02}.json') for i in range(64)]
        lineage=[g['lineage'] for g in graphs]
        hue=[m.read(e.saved/'color-scale'/name/f'{i}.json') for i in range(64)]
        area={i for i,h in enumerate(hue) if h['block']>=.05}
        pixels={i for i,h in enumerate(hue) if h['pixel']>=.05}
        hit,good,discovery=[{i for i,l in enumerate(label) if all((v['choices'][i]==l if tag=='choices' else f'{i:02}'+l in v[tag]) for v in votes)} for tag in ['choices','strong','novel']]
        (old if not k else new).extend([area,hit,good,discovery])
        f=e.features(name)
        sim=e.similarities(f)
        print(name,'pixel',len(pixels),'broad',len(area),'broad strong',len(area&good),'broad discovery',sorted(area&discovery))
        print('Nearest within',round(float(median(sim.max(1))),4),'distinct donors',len({d for l in lineage for d in l['parents']}))
        types=[l.get('profile') or g['images'][0]['field']['op'] for l,g in zip(lineage,graphs)]
        print('Sources',Counter(types).most_common(8))
        for t in sorted(set(types)):
            idx={i for i,x in enumerate(types) if x==t}
            if len(idx)>=4:print(t,len(idx),'preference',len(idx&hit),'strong',len(idx&good),'discoveries',len(idx&discovery),'broad',len(idx&area))
        groups=[]
        for page in [8,9,10]:
            src='best-1750-'+str(page)
            gallery=e.features(src)
            labels=[m.read(m.r/src/f'{i:02}.json')['lineage'].get('experiment','free') for i in range(64)]
            s=e.similarities(np.concatenate([f,gallery]))[:64,64:]
            groups.extend([(float(row.max()),i,labels[row.argmax()],src+'/'+str(row.argmax())) for i,row in enumerate(s)])
        print('Nearest on v1750 pages',round(median(a[0] for a in groups),4),Counter(a[2] for a in groups).most_common(5))
        print('Closest',[(round(a,3),i,k,s) for a,i,k,s in sorted(groups,reverse=True)[:3]])
    for idx,cond in [(new[0]-old[0],'gained'),(old[0]-new[0],'lost'),(new[0]&old[0],'kept')]:
        print(cond,len(idx),'preference',len(idx&old[1]),len(idx&new[1]),'strong',len(idx&old[2]),len(idx&new[2]),'discovery',len(idx&old[3]),len(idx&new[3]))
for study in sys.argv[1:]:
    review(study,{'sorrel':['sorrelLayers','sorrelRegions'],'mallow':['mallowFixed','mallowMoving'],
                  'burdock':['burdockScreen','burdockCut'],'fallow':['fallowOld','fallowNew']}[study])
