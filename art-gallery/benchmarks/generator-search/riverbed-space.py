"""Compare each set with fixed positions and with a related branch construction.
Choose files from graph identity alone. No output scores enter the generator.
"""
from pathlib import Path
from collections import Counter
import importlib.util,json
from statistics import median
import numpy as np
spec=importlib.util.spec_from_file_location('spatial_echo','spatial-echo.py')
e=importlib.util.module_from_spec(spec)
spec.loader.exec_module(e)
def lineage(name):
    return json.loads((e.root/(name+'.json')).read_text())['lineage']
def find_tension():
    chosen=[]
    for k in range(1661,1725):
        e.stop()
        hits=[f'{k}/{i:02}' for i in range(64) if lineage(f'{k}/{i:02}').get('experiment')=='tension']
        assert len(hits)==1
        chosen.extend(hits)
    return chosen
def compare(name,rows,labels):
    v=e.features(name)
    s=e.similarities(np.concatenate([v,rows]))[:64,64:]
    pairs=[(round(float(row.max()),4),i,labels[row.argmax()]) for i,row in enumerate(s)]
    print(name,labels[0],round(median(q[0] for q in pairs),4),sorted(pairs,reverse=True)[:3])
    return pairs
labels=find_tension()
rows=[]
for h in labels:
    e.stop()
    rows.append(e.descriptor(e.root/(h+'.png')))
for name in ['riverbedOld','riverbedNew']:
    compare(name,np.stack(rows),labels)
    pairs=[]
    for page in range(8,11):
        src=f'best-1740-{page}'
        idx=[i for i in range(64) if lineage(f'{src}/{i:02}').get('experiment')!='tension']
        assert len(idx)==63
        pairs.extend(compare(name,e.features(src)[idx],[f'{src}/{i:02}' for i in idx]))
    print('Three sets without tension',name,round(median(v for v,i,h in pairs),4),
          Counter(lineage(h).get('experiment','free') for _,_,h in pairs).most_common(7))
