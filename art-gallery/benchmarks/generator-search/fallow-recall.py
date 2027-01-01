"""Check whether top spatial matches use an identical keeper. No evaluation feeds generation."""
from pathlib import Path
import importlib.util,json
import numpy as np
from collections import Counter
spec=importlib.util.spec_from_file_location('spatial_echo','spatial-echo.py')
e=importlib.util.module_from_spec(spec)
spec.loader.exec_module(e)
def lineage(h):return json.loads((e.root/(h+'.json')).read_text())['lineage']
def sources(h):
    l=lineage(h)
    return {(s['id'],s['j']) for s in l.get('signals',[]) if 'j' in s}
def entries(f):return [f'{f}/{i:02}' for i in range(64)]
controls=['best-1750-'+str(i) for i in [8,9,10]]
names=sum([entries(f) for f in controls],[])
drivers=[sources(h) for h in names]
old=np.concatenate([e.features(f) for f in controls])
for name in ['sorrelRegions','mallowMoving','burdockScreen','burdockCut','fallowOld','fallowNew']:
    e.stop()
    if not (e.root/name/'63.png').exists():continue
    x=e.features(name)
    sims=e.similarities(np.concatenate([x,old]))[:64,64:]
    source=[sources(h) for h in entries(name)]
    independent=np.array([[not a&b for a in source] for b in source])
    within=e.similarities(x)
    different=within*independent
    print(name,'within with disjoint sources',round(float(np.median(different.max(1))),4),
          'pairs above .75',int((within>.75).sum()//2),'disjoint above .75',int((different>.75).sum()//2))
    repeated=np.array([[bool(a&b) for b in drivers] for a in source])
    novel=np.where(repeated,0,sims)
    top=np.argsort(-sims.max(1))[:6]
    print(name,'seen',int(repeated.any(1).sum()),'nearest',round(float(np.median(sims.max(1))),4),
          'excluding exact sources',round(float(np.median(novel.max(1))),4))
    print([(int(i),names[sims[i].argmax()],round(float(sims[i].max()),3),int(repeated[i,sims[i].argmax()])) for i in top])
    for ref in ['gallery','rl','saved']:
        y=e.features(ref)
        sim=e.similarities(np.concatenate([x,y]))[:64,64:]
        print(ref,'median to reference',round(float(np.median(sim.max(1))),3),
              'reference to set',round(float(np.median(sim.max(0))),3),
              'distinct closest',len(set(sim.argmax(1))))
