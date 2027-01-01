"""Find possible repetitions to inspect. This does not rate or filter artwork."""
from pathlib import Path
import json, sys
import numpy as np
from PIL import Image

root=Path('../../dist/atelier/runs')
saved=Path('favorite-study/20270101')
out=saved/'spatial'
out.mkdir(exist_ok=True)

def stop():
    if (root/'STOP').exists():raise SystemExit(2)

def descriptor(path):
    with Image.open(path) as im:
        assert im.size==(900,900)
        y=np.asarray(im.convert('RGB'),np.float32)@np.array([.2126,.7152,.0722],dtype=np.float32)
    def mean(a):
        return a.reshape(20,45,20,45).mean(axis=(1,3))
    tone=mean(y)
    detail=np.sqrt(np.maximum(0,mean(y*y)-tone*tone))
    def scale(a):
        a=a-a.mean()
        return a/max(float(np.linalg.norm(a)),8.)
    return np.stack((scale(tone),scale(detail)))

def features(name):
    stop()
    count=132 if name=='saved' else 64
    cache=out/(name+'.npy')
    if not cache.exists():
        rows=[]
        for i in range(count):
            stop()
            path=saved/f'{i:03}.png' if name=='saved' else root/name/f'{i:02}.png'
            rows.append(descriptor(path))
        with cache.with_suffix('.tmp').open('wb') as f:np.save(f,np.stack(rows))
        cache.with_suffix('.tmp').replace(cache)
    data=np.load(cache,allow_pickle=False)
    assert data.shape==(count,2,20,20) and np.isfinite(data).all()
    return data

def similarities(data):
    n=len(data)
    a,b=[x.reshape(n,-1) for x in data.transpose(1,0,2,3)]
    best=np.zeros((n,n),np.float32)
    for mirror in (False,True):
        for k in range(4):
            stop()
            image=np.rot90(data[:,:,:,::-1] if mirror else data,k,axes=(-2,-1))
            x,y=[z.reshape(n,-1) for z in image.transpose(1,0,2,3)]
            # Tonal reversal can preserve a layout. Local variation should
            # still lie in the same patches after the same spatial change.
            sim=.60*np.abs(a@x.T)+.40*(b@y.T)
            best=np.maximum(best,sim)
    np.fill_diagonal(best,0.)
    assert np.allclose(best,best.T,atol=2e-5)
    return best

def inspect(key):
    chunks=key.split('+')
    data=np.concatenate([features(n) for n in chunks])
    sim=similarities(data)
    n=len(sim)
    ids=[f'{k}/{j:02}' for k in chunks for j in range(132 if k=='saved' else 64)]
    top=np.triu_indices(n,1)
    pairs=[(int(top[0][m]),int(top[1][m])) for m in np.argsort(-sim[top])[:24]]
    summary={'count':n,'median':round(float(np.median(sim.max(1))),4),
             'pairs':[[ids[i],ids[j],round(float(sim[i,j]),4)] for i,j in pairs]}
    if key=='saved':
        groups=json.loads((saved/'analysis.json').read_text())['groups']
        kin=np.zeros_like(sim,dtype=bool)
        for items in groups.values():
            kin[np.ix_(items,items)]=True
        summary['sameSeriesTop24']=sum(bool(kin[i,j]) for i,j in pairs)
        summary['outsideSeriesMedian']=round(float(np.median(np.where(kin,0,sim).max(1))),4)
    print(key,summary['median'],summary.get('sameSeriesTop24',''),summary.get('outsideSeriesMedian',''),summary['pairs'][:3],flush=True)
    dest=out/(key+'.json')
    dest.with_suffix('.tmp').write_text(json.dumps(summary))
    dest.with_suffix('.tmp').replace(dest)

if __name__=='__main__':
    for name in sys.argv[1:]:inspect(name)
