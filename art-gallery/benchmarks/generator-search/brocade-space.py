"""Compare each of 64 position trials to equal outside reference sets.
No ranking, filtering or gallery changes. Run after spatial-echo.py.
"""
from pathlib import Path
import json
import numpy as np
import importlib.util

module = importlib.util.spec_from_file_location('spatial_echo',Path(__file__).with_name('spatial-echo.py'))
echo = importlib.util.module_from_spec(module)
module.loader.exec_module(echo)
root = echo.root
names = [f'best-1700-{i}' for i in (12,13,14)]
for test in ['selvedgeOld','selvedgeNew','palisadeOld','palisadeNew']:
    if not (echo.out/(test+'.npy')).exists():continue
    similar=echo.similarities(echo.features(test))
    chips=[json.loads((root/test/f'{i:02}.json').read_text())['lineage']['parents'] for i in range(64)]
    for slot,title in ((0,'ground'),(-1,'foreground')):
        sources=[parents[slot] for parents in chips]
        print(test,title,'distinct',len(set(sources)),'repeated pairs',
              sum(value==other for i,value in enumerate(sources) for other in sources[:i]))
    print(test,'different ordered source pairs',len({tuple(row) for row in chips}))
    links=sorted([(float(similar[i,j]),i,j,chips[i][-1]==chips[j][-1]) for i in range(64) for j in range(i)],reverse=True)
    print(test,'strongest 24 same last source',sum(q[-1] for q in links[:24]),'top',links[:4])
    hits = []
    for name in names:
        batch = echo.features(name)
        # Exclude the one eligible position so the same comparison is made for both sides.
        meta = [json.loads((root/name/f'{i:02}.json').read_text())['lineage'] for i in range(64)]
        isCycle=test.startswith('selvedge')
        # Remove the two possible tilings or the one shore/orbit slot.
        idx=[i for i,t in enumerate(meta) if t.get('experiment') not in (('soundings','orbit') if isCycle else ('tiling',))]
        assert len(idx)==(63 if isCycle else 62)
        paired = np.concatenate([echo.features(test),batch[idx]])
        sim = echo.similarities(paired)[:64,64:]
        for i,row in enumerate(sim):
            j = idx[row.argmax()]
            hits.append((round(float(row.max()),4),i,name,j,meta[j].get('experiment','free')))
    print(test,'Median closest layout to the other positions',round(float(np.median([row[0] for row in hits])),4))
    print(sorted(hits,reverse=True)[:6])
