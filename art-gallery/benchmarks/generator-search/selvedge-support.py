"""Visibility check on completed comparisons only, never called by a generator."""
import json
from pathlib import Path
import numpy as np
from PIL import Image
root=Path('../../dist/atelier/runs')
def support(k):
    if (root/'STOP').exists():raise SystemExit(2)
    with Image.open(root/(k+'.png')) as im:
        assert im.size==(900,900)
        pixels=np.array(im.convert('RGB'),np.int16)
    median=np.array([np.searchsorted(np.cumsum(np.bincount(c.ravel())),405000) for c in pixels.transpose(2,0,1)])
    return round(100*(np.abs(pixels-median).max(axis=2)>12).mean(),4)
for folder in [*[f'best-1700-{i}' for i in (12,13,14)],*[f'best-1720-{i}' for i in range(3)],'selvedgeOld','selvedgeNew']:
    rows=[]
    for i in range(64):
        k=f'{folder}/{i:02}'
        meta=json.loads((root/(k+'.json')).read_text())['lineage']
        rows.append((support(k),i,meta.get('experiment','free')))
    print(folder,sorted(rows)[:4],flush=True)
