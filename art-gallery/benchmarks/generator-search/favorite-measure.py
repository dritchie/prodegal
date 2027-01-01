"""Descriptive measurements from the 900px renders. Never rank drawings."""
from pathlib import Path
import sys,json
import numpy as np
from PIL import Image
from hue_counts import hues,root

snapshot=Path('favorite-study')/sys.argv[1]
groups=json.loads((snapshot/'analysis.json').read_text())['groups']
def record(path):
    if (root/'STOP').exists():raise SystemExit(2)
    with Image.open(path) as im:
        assert im.size==(900,900)
        a=np.asarray(im.convert('RGB'))
    two=hues(a[3::6,3::6].reshape(-1,3))[0]>=.05
    pixels=a.astype(np.float32)/255
    def similarity(b):
        x=b-b.mean(axis=(0,1),keepdims=True)
        norm=float(np.mean(x*x))
        if norm<.0016:return 0
        return round(float(np.mean(x*x[::-1,::-1]))/norm,4)
    # The half-turn test uses every pixel in each 30x30 square.
    broad=pixels.reshape(30,30,30,30,3).mean(axis=(1,3))
    raw=similarity(pixels)
    large=similarity(broad)
    resid=(pixels.reshape(30,30,30,30,3)-broad[:,None,:,None,:]).reshape(900,900,3)
    fine=similarity(resid)
    y=broad@np.array([.2126,.7152,.0722])
    return dict(file=path.stem,coarse=large,fine=fine,two=bool(two),raw=raw,dark=bool(y.mean()<.28),center=round(float(y[10:20,10:20].mean()-y.mean()),4))

def summarize(name,files,bygroup=False):
    dest=snapshot/(name+'.json')
    if dest.exists():rows=json.loads(dest.read_text())
    else:
        rows=[record(p) for p in files]
        p=dest.with_suffix('.tmp')
        p.write_text(json.dumps(rows))
        p.replace(dest)
    print(name,len(rows),end=' ')
    for k,f in [('half',lambda m:m['coarse']>=.7),('residual',lambda m:m['coarse']>=.7 and m['fine']!=0 and m['fine']<.4),
                ('two',lambda m:m['two']),('dark',lambda m:m['dark']),('light core',lambda m:m['center']>.1),('dark core',lambda m:m['center']<-.1)]:
        ix={i for i,m in enumerate(rows) if f(m)}
        print(k,len(ix),('/'+str(sum(bool(ix.intersection(v)) for v in groups.values())) if bygroup else ''),end=' ')
    print()
    if bygroup:
        print('Selected references',[(i,rows[i]['coarse'],rows[i]['fine']) for i in [10,16,44,103]])
        print('Strong coarse, weak fine',[(i,m['coarse'],m['fine']) for i,m in enumerate(rows) if m['coarse']>=.7 and m['fine']!=0 and m['fine']<.4][:14])
summarize('saved',[snapshot/f'{i:03}.png' for i in range(sum(map(len,groups.values())))],True)
for v in sys.argv[2:]:
    names=[f'best-{v}-{j}' for j in range(3)] if v.isdigit() else [v]
    summarize(v,[root/name/f'{i:02}.png' for name in names for i in range(64)])
