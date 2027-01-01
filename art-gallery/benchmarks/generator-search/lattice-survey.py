"""Measure how much structure recurs in two independent directions, at two scales.
Read the original references locally. No changes to source works or evaluation.
"""
from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np
import json,sys
dist=Path('../../dist')
atlas=dist/'graph-training/rloo/keeper-e10/keeper-atlas'
root=dist/'atelier/runs'
private=Path('favorite-study/20270101')
cache=private/'lattice'
cache.mkdir(exist_ok=True)
def stop():
    if (root/'STOP').exists():raise SystemExit(2)
def files(name):
    if name=='keeper':return [atlas/(r['sha']+'.webp') for r in json.loads((atlas/'data.json').read_text())]
    if name=='saved':return [private/f'{i:03}.png' for i in range(132)]
    return [root/name/f'{i:02}.png' for i in range(64)]
# At 160 px use linear correlation through displacement 60, normalizing
# the two overlapping windows by their energies. Ignore trivial offsets.
n=160
y,x=np.mgrid[0:61,-60:61]
dist2=x*x+y*y
keep=(dist2>=16**2)&(dist2<=60**2)&((y>0)|(x>0))
x,y=x[keep],y[keep]
def score(v):
    v-=v.mean()
    a=np.fft.rfft2(v,s=(224,224),axes=(0,1))
    b=np.fft.irfft2((a*a.conj()).real)
    e=np.pad((v*v).cumsum(0).cumsum(1),((1,0),(1,0)))
    def energy(x,y):
        i,j=np.maximum(x,0),np.maximum(y,0)
        u,w=n+np.minimum(x,0),n+np.minimum(y,0)
        return e[w,u]-e[j,u]-e[w,i]+e[j,i]
    den=np.maximum(np.sqrt(np.maximum(0,energy(x,y)*energy(-x,-y))),(n-np.abs(x))*(n-y)*2.5**2)
    return b[y,x]/den
def observe(path):
    stop()
    with Image.open(path) as im:
        assert im.size==((320,320) if path.suffix=='.webp' else (900,900))
        grid=im.convert('L').resize((n,n),Image.Resampling.LANCZOS)
    broad=np.array(grid.filter(ImageFilter.GaussianBlur(1.7)),float)
    fine=np.array(grid.filter(ImageFilter.GaussianBlur(.4)),float)-broad
    gy,gx=np.gradient(fine)
    a,b=np.linalg.eigvalsh(np.array([[(gx*gx).mean(),(gx*gy).mean()],[(gx*gy).mean(),(gy*gy).mean()]]))
    f,g=score(broad),score(fine)
    match=np.minimum(f/.62,g/.45)
    i=match.argmax()
    other=(x*y[i]-y*x[i])**2>.40*(x*x+y*y)*(x[i]**2+y[i]**2)
    j=np.where(other,match,-100).argmax()
    return [a/max(b,.01),match[i],match[j],x[i],y[i],x[j],y[j]]
def read(name):
    stop()
    target=cache/(name+'.npy')
    paths=files(name)
    if not target.exists():
        result=np.stack([observe(p) for p in paths])
        with target.with_suffix('.tmp').open('xb') as f:np.save(f,result)
        target.with_suffix('.tmp').replace(target)
    result=np.load(target,allow_pickle=False)
    assert result.shape==(len(paths),7) and np.isfinite(result).all()
    return result
def tests(t):
    a=t[:,1]>=1
    b=t[:,2]>=1
    return a,b,b&(t[:,0]>.17)
if __name__=='__main__':
    for key in sys.argv[1:]:
        t=np.concatenate([read(name) for name in key.split('+')])
        a,b,c=tests(t)
        print(key,len(t),int(a.sum()),int(b.sum()),int(c.sum()),np.where(c)[0][:32],flush=True)
