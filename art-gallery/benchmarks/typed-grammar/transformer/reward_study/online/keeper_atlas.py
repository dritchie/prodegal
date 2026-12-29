"""Build browsing thumbnails and verified score manifest from the four source galleries."""
import json,hashlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.special import expit
from scipy.stats import rankdata
base=Path('../../../../../dist/graph-training/rloo/keeper-e10')
out=base/'keeper-atlas';out.mkdir(exist_ok=True)
s=np.load('head-bench/keeper-atlas.npz')
models=['base','spectral','tanh','gaussian','spline','ensemble','conservative','control','tips','siglip','dino']
ranks=np.stack([rankdata(s[k]) for k in models[:6]])
items=[]
offset=0
for j,folder in enumerate(['grammar_live','grammar_active','grammar_active2','grammar_active3']):
    m={i['id']:i['sha'] for i in json.load(open(folder+'/manifest.json'))['items']}
    a=np.load('grammar_bench/split.npz' if j==0 else folder+'/labels.npz')
    train=a['fold']!=0 if j==0 else a['source']!='test'
    for pos in np.flatnonzero(train & (a['y']==1)):
        i=len(items);key=int(a['ids'][pos])
        assert s['index'][i]==pos+offset and s['ids'][i]==key
        path=['grammar-live','active-live','active2-live','active3-live'][j]+f'/{key}.webp'
        items.append(dict(id=key,study=j,file=path,sha=m[key],scores={k:float(expit(s[k][i])) for k in models},spread=float(np.ptp(ranks[:,i])/len(s['ids']))))
    offset+=len(train)
assert len(items)==len({i['file'] for i in items})==2513
def verify(r):
    src=base/r['file']
    assert hashlib.sha256(src.read_bytes()).hexdigest()==r['sha'],str(src)
    p=out/(r['sha']+'.webp')
    with Image.open(src) as im:
        assert im.size==(900,900)
        if not p.exists():
            tmp=p.with_suffix('.part')
            im.convert('RGB').resize((320,320),Image.Resampling.LANCZOS).save(tmp,'WEBP',quality=89,method=1)
            tmp.replace(p)
    with Image.open(p) as im:assert im.size==(320,320)
with ThreadPoolExecutor(5) as pool:
    for i,_ in enumerate(pool.map(verify,items)):
        if i%500==0:print(i)
tmp=out/'data.tmp';tmp.write_text(json.dumps(items,allow_nan=False));tmp.replace(out/'data.json')
print('complete',len(items),len({r['sha'] for r in items}))
