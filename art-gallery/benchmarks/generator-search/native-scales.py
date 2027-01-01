"""Native detail, contrast and distribution, without an aesthetic score."""
from pathlib import Path
import json,sys,statistics
from PIL import Image
import numpy as np
from hue_counts import root
private=Path('favorite-study')/'20270101'
shadow='--shadow' in sys.argv
out=private/('shadows' if shadow else 'scales')
out.mkdir(parents=True,exist_ok=True)
def average(a,k):
    n=len(a)//k
    return a.reshape(n,k,n,k).mean(axis=(1,3))
def measure(fn):
    with Image.open(fn) as im:
        assert im.size==(900,900)
        a=np.asarray(im.convert('RGB'),np.float32)/255
    y=a @ np.array([.2126,.7152,.0722],dtype=np.float32)
    # Exact variance decomposition with nested square windows.
    v=float(y.var())
    d={k:float(average(y,k).var()) for k in [3,15,45,225]}
    bands=[v,d[3],d[15],d[45],d[225],0]
    fractions=[max(0,x-z)/(v+1e-12) for x,z in zip(bands,bands[1:])]
    detail=np.maximum(0,average(y*y,15)-average(y,15)**2).ravel()
    if shadow:
        # Compare structure *within* equally sized patches. Rank by
        # luminance in each image so a pale page can have shadows too.
        shade=average(y,15).ravel().argsort(kind='stable')[:1800]
        return dict(file=fn.stem,share=float(detail[shade].sum()/(detail.sum()+1e-12)),
                    spread=float(np.sqrt(detail[shade].mean())),lit=float((y>.6).mean()))
    ordered=np.sort(detail)[::-1]
    share=float(np.searchsorted(ordered.cumsum(),ordered.sum()*.8)/3600) if ordered.sum()>.001 else None
    span=float(np.max(np.ptp(a,axis=(0,1))))
    return dict(file=fn.stem,brightness=float(y.mean()),contrast=v**.5,fractions=fractions,detail=share,
                spread=span,white=float((y>.965).mean()),light=float((y>.6).mean()))
def run(key):
    dest=out/(key+'.json')
    if key=='saved':paths=[private/f'{i:03}.png' for i in range(132)]
    else:
        dirs=[key] if not key.isdigit() else [f'best-{key}-{i}' for i in range(3)]
        paths=[root/d/f'{i:02}.png' for d in dirs for i in range(64)]
    if dest.exists():rows=json.loads(dest.read_text())
    else:
        rows=[]
        for p in paths:
            if (root/'STOP').exists():raise SystemExit(2)
            temp=out/(key+'-'+str(len(rows))+'.json')
            if not temp.exists():
                tmp=temp.with_suffix('.tmp')
                tmp.write_text(json.dumps(measure(p)))
                tmp.replace(temp)
            rows.append(json.loads(temp.read_text()))
        tmp=dest.with_suffix('.tmp')
        tmp.write_text(json.dumps(rows))
        tmp.replace(dest)
    assert len(rows)==len(paths)
    if shadow:
        print('Shadows',key,len(rows),'share, spread, above .6',*[round(statistics.median(r[k] for r in rows),4) for k in ('share','spread','lit')],flush=True)
        return
    print(key,len(rows),'dark',sum(r['brightness']<.28 for r in rows),'flat',sum(r['spread']<.035 for r in rows),
          'low contrast',sum(r['contrast']<.025 for r in rows),'white >2%',sum(r['white']>.02 for r in rows),
          'contrast, detail, above .6',*[round(statistics.median(r[k] for r in rows if r[k] is not None),4) for k in ('contrast','detail','light')],
          'bands',np.round(np.median([r['fractions'] for r in rows],axis=0),3).tolist(),flush=True)
for key in sys.argv[1:]:
    if key!='--shadow':run(key)
