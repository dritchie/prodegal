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
names = [f'best-1640-{i}' for i in (12,13,14)]
for test in ['casementOld','casementNew']:
    hits = []
    for name in names:
        batch = echo.features(name)
        # Exclude the one eligible position so the same comparison is made for both sides.
        meta = [json.loads((root/name/f'{i:02}.json').read_text())['lineage'] for i in range(64)]
        idx = [i for i,t in enumerate(meta) if (t.get('experiment'),t.get('mode')) != ('routing','shade')]
        assert len(idx)==63
        paired = np.concatenate([echo.features(test),batch[idx]])
        sim = echo.similarities(paired)[:64,64:]
        for i,row in enumerate(sim):
            j = idx[row.argmax()]
            hits.append((round(float(row.max()),4),i,name,j,meta[j].get('experiment','free')))
    print(test,'Median closest layout to the other 63 positions',round(float(np.median([row[0] for row in hits])),4))
    print(sorted(hits,reverse=True)[:6])
