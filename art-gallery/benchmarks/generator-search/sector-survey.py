"""Measure how much structure recurs at a common angle, at two scales.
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
cache=private/'rotation'
cache.mkdir(exist_ok=True)
def stop():
    if (root/'STOP').exists():raise SystemExit(2)
def files(name):
    if name=='keeper':return [atlas/(r['sha']+'.webp') for r in json.loads((atlas/'data.json').read_text())]
    if name=='saved':return [private/f'{i:03}.png' for i in range(132)]
    return [root/name/f'{i:02}.png' for i in range(64)]
# Eight samples per 4 degrees, normalized auto-correlation at every lag.
# Subtract the mean of each ring so circles alone don't score.
theta=np.arange(720)*(2*np.pi/720)
radius=np.arange(11,157,2)[:,None]
x=np.rint(159.5+radius*np.cos(theta)).astype(int)
y=np.rint(159.5+radius*np.sin(theta)).astype(int)
harmonics=np.zeros((15,720))
for k in range(2,17):
    harmonics[k-2,np.rint(np.arange(1,k)*720/k).astype(int)]=1/(k-1)
def scores(yx):
    rings=yx[y,x].astype(float)
    rings-=rings.mean(1,keepdims=True)
    power=(np.abs(np.fft.rfft(rings))**2).sum(0)
    corr=np.fft.irfft(power)
    return harmonics@(corr/max(corr[0],rings.size*2.5**2))
def observe(path):
    stop()
    with Image.open(path) as im:
        assert im.size==((320,320) if path.suffix=='.webp' else (900,900))
        grid=im.convert('L').resize((320,320),Image.Resampling.LANCZOS)
    broad=np.asarray(grid.filter(ImageFilter.GaussianBlur(3.2)),float)
    fine=np.asarray(grid.filter(ImageFilter.GaussianBlur(.72)),float)-broad
    return np.stack((scores(broad),scores(fine)))
def read(name):
    stop()
    target=cache/(name+'.npy')
    paths=files(name)
    if not target.exists():
        result=np.stack([observe(p) for p in paths])
        with target.with_suffix('.tmp').open('xb') as f:np.save(f,result)
        target.with_suffix('.tmp').replace(target)
    result=np.load(target,allow_pickle=False)
    assert result.shape==(len(paths),2,15) and np.isfinite(result).all()
    return result
def tests(t):
    broad=t[:,0]>.62
    fine=t[:,1]>.47
    orders=np.arange(2,17)
    return broad.any(1),(broad&fine).any(1),((broad&fine)&(orders>=4)).any(1)
if __name__=='__main__':
    for key in sys.argv[1:]:
        t=np.concatenate([read(name) for name in key.split('+')])
        a,b,c=tests(t)
        print(key,len(t),int(a.sum()),int(b.sum()),int(c.sum()),np.where(c)[0][:18],flush=True)
