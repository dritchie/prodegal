"""Measure archived inputs, keeping judgments separate from visibility."""
from pathlib import Path
import json,re,sys
from collections import Counter
import numpy as np
from PIL import Image
r=Path('../../dist/atelier/runs')
def stop():
    if (r/'STOP').exists():raise SystemExit(2)
def files():
    for folder in sorted(r.iterdir()):
        stop()
        v=folder.name
        if not ((v.isdigit() and 1250<=int(v)<=1715) or
                (re.fullmatch('best-1[0-9]+-[0-9]+',v) and int(v.split('-')[1])<=1730)):continue
        for f in sorted(folder.glob('[0-9][0-9].json')):
            yield f

def trunk(g):
    if g['version']!=2 or len(g.get('images',[]))!=1:return
    layer=g['images'][0]
    if layer.get('kind')!='paint' or 'mask' in layer:return
    t=layer.get('field')
    ops=[]
    while isinstance(t,dict) and 'op' in t:
        op=t['op']
        ops.append(op)
        if op in ['fracture','growth','branches']:
            if t.get('channel')=='orientation':return list(reversed(ops)),t,layer
            return
        if op=='patternChannel': t=t['source']
        elif op in ['traceFlow','stipplePattern','contourBands','hatching']:t=t['field']
        else:t=t.get('a')
def area(path):
    stop()
    with Image.open(path.with_suffix('.png')) as im:
        assert im.size==(900,900)
        pixels=np.asarray(im.convert('RGB'),np.int16)
    med=np.array([np.searchsorted(np.cumsum(np.bincount(c.ravel())),405000) for c in pixels.transpose(2,0,1)])
    return round(float((np.abs(pixels-med).max(axis=2)>12).mean()),6)
def scan():
    samples=[]
    free=0
    for path in files():
        g=json.loads(path.read_text())
        l=g.get('lineage',{})
        if l.get('kind')!='keeper-forest' or l.get('experiment'):continue
        free+=1
        a=trunk(g)
        if not a:continue
        ops,driver,paint=a
        key=str(path.relative_to(r).with_suffix(''))
        samples.append(dict(key=key,seed=g['seed'],ops=ops,material=paint['treatment'],
            width=driver.get('crackWidth',driver.get('baseWidth',driver.get('strokeWidth'))),
            ceiling=driver.get('maxChildren'),area=area(path)))
    print('Free graphs',free)
    return samples
if __name__=='__main__':
    stop()
    if len(sys.argv)>1:
        for name in sys.argv[1:]:
            paths=sorted((r/name).glob('[0-9][0-9].json'))
            assert len(paths)==64
            print(name,sorted((area(p),p.stem,json.loads(p.read_text())['lineage'].get('experiment','free')) for p in paths)[:4],flush=True)
        raise SystemExit
    dest=r/'penumbra/archive.json'
    if not dest.exists():
        rows=scan()
        with dest.with_suffix('.tmp').open('x') as f:json.dump(rows,f)
        dest.with_suffix('.tmp').replace(dest)
    samples=json.loads(dest.read_text())
    print('Rows',len(samples),'distinct seeds',len(set(t['seed'] for t in samples)))
    for key in ['branches','fracture','growth']:
        group=[t for t in samples if t['ops'][0]==key]
        print(key,len(group),*[sum(t['area']<k for t in group) for k in [.02,.05,.1]],Counter(t['material'] for t in group))
    for t in sorted(samples,key=lambda t:t['area']):
        if t['area']<.06 or t['key'] in ['best-1700-8/22','best-1700-9/46','best-1700-0/14','best-1700-2/17','best-1700-2/44']:
            print(t['key'],t['area'],'/'.join(t['ops']),t['material'],t['width'],t['ceiling'])
