"""Measure the change in edge discontinuity, retaining untouched native pairs."""
import json, random, os
from pathlib import Path
from PIL import Image
import numpy as np

root=Path('../../dist/atelier/runs')
out=root/'frame'
blind=out/'blind'
blind.mkdir(exist_ok=True)
positions=list('AB'*32)
random.Random(221604).shuffle(positions)
rows=[]
def load(p):
    with Image.open(p) as im:
        assert im.size==(900,900)
        return np.asarray(im.convert('RGB'),dtype=np.int16)
def jump(arr):
    # Pixel four previously sampled beyond the edge and pixel five did not.
    return float(np.mean([np.mean(np.abs(im[4]-im[5])) for im in
                          (arr,arr[::-1],arr.transpose(1,0,2),arr.transpose(1,0,2)[::-1])]))
for i,side in enumerate(positions):
    if (root/'STOP').exists():raise SystemExit(2)
    graph=json.loads((out/f'{i:02}.json').read_text())
    source=graph['lineage']['frameSource']
    old=root/(source+'.png')
    new=out/f'{i:02}.png'
    a,b=load(old),load(new)
    assert np.array_equal(a[5:-5,5:-5],b[5:-5,5:-5])
    for k in 'AB':
        path=new if side==k else old
        dest=blind/f'{i:02}-{k}.png'
        if not dest.exists():os.link(path,dest)
        assert os.path.samefile(path,dest)
    rows.append(dict(source=source,frame=side,before=jump(a),after=jump(b),changed=int(np.any(a!=b,axis=2).sum())))
assert len({r['source'] for r in rows})==64
tmp=out/'pairs.tmp'
tmp.write_text(json.dumps(rows))
tmp.replace(out/'pairs.json')
print('edge change',np.median([r['before'] for r in rows]),np.median([r['after'] for r in rows]))
