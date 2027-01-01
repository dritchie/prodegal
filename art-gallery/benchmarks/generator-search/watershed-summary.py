"""Look at scale and chemistry after drawing, with no selection of works."""
from pathlib import Path
import json,sys,importlib.util
from statistics import median
from collections import Counter
import numpy as np
spec=importlib.util.spec_from_file_location('compare','penumbra-summary.py')
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
r=m.r
def scores(name,group,second):
    folder=r/name
    p=m.read(folder/'pairs.json')
    votes=m.read(folder/'votes.json')
    side=[('A' if t['first']=='B' else 'B') if second else t['first'] for t in p]
    sets=[{i for i,k in enumerate(side) if all(f'{i:02}'+k in b[tag] for b in votes)} for tag in ['strong','novel']]
    lineages=[m.read(r/group/f'{i:02}.json')['lineage'] for i in range(64)]
    f=m.e.features(group)
    s=m.e.similarities(f)
    hues=[m.read(m.e.saved/'color-scale'/group/(str(i)+'.json'))['block'] for i in range(64)]
    print(group,'broad hues',sum(h>=.05 for h in hues),'median nearest',round(float(median(s.max(1))),4))
    for label in ['forks','size','order']:
        if 'stats' not in lineages[0]:break
        vals=[g['stats'][label] for g in lineages]
        print(label,min(vals),median(vals),max(vals))
    if name=='dendrite':
        rows=next(json.loads(a.split(' ',2)[2]) for a in (r/'winds/denGains.log').read_text().splitlines() if a.startswith('areas '+group+' '))
        print('support',len(rows),'median',round(median(z[1] for z in rows),4))
        for lo,hi in [(0,.055),(.055,.2),(.2,.75),(.75,1.01)]:
            idx={z[0] for z in rows if lo<=z[1]<hi}
            print(lo,hi,len(idx),len(idx&sets[0]),len(idx&sets[1]),sorted(idx&sets[0]))
        for a,b in sorted({(z[2],z[3]) for z in rows}):
            t=[z for z in rows if z[2]==a and z[3]==b]
            print('rate',a,b,len(t),'median',round(median(z[1] for z in t),3),'strong',sorted(z[0] for z in t if z[0] in sets[0]))
    if name=='riverbed':
        for offset in (0,1):
            idx=set(range(offset,64,2))
            print('key mod 4',offset*2+1,'shared',len(idx&sets[0]),len(idx&sets[1]),'broad',sum(hues[i]>=.05 for i in idx))
        print('donors',len({p for g in lineages for p in g.get('parents',[])}))
        for i in range(min(len(g['parents']) for g in lineages)):
            print(i,Counter(g['parents'][i] for g in lineages).most_common(3))
for study in sys.argv[1:]:
    groups={'swale':['swaleFlat','swaleTint'],'watershed':['watershedTree','watershedGap'],'dendrite':['dendriteOrigin','dendriteFeed'],'oxbow':['oxbowLine','oxbowLoop'],'riverbed':['riverbedOld','riverbedNew']}[study]
    m.vote(study)
    for k,group in enumerate(groups):scores(study,group,k)
