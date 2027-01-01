"""Rebuild visual references from positive votes only. No aesthetic ranking."""
from pathlib import Path
from PIL import Image
import json, numpy as np
base=Path(__file__).resolve().parents[2]/'dist'
atlas=base/'graph-training/rloo/keeper-e10/keeper-atlas'
out=base/'atelier/runs/references'
out.mkdir(exist_ok=True,parents=True)
rows=json.loads((atlas/'data.json').read_text())
assert len({r['sha'] for r in rows})==len(rows)
thumbs=[]
features=[]
for row in rows:
 with Image.open(atlas/(row['sha']+'.webp')) as im:
  thumb=im.convert('RGB').resize((144,144))
 thumbs.append(thumb)
 a=np.array(thumb.convert('L'),float)
 z=(a-a.mean())/(a.std()+5)
 spectrum=np.abs(np.fft.fftshift(np.fft.fft2(z)))**2
 y,x=np.mgrid[-72:72,-72:72]
 radius=np.hypot(x,y)
 def profile(weights,dist,bins):
  v=np.histogram(dist,bins,weights=weights)[0]
  return np.sqrt(v/(v.sum()+1e-6))
 features.append(np.r_[profile(spectrum,radius,[0,2,4,8,16,32,64,110]),
  profile(spectrum,np.arctan2(y,x)%np.pi,np.linspace(0,np.pi,9)),
  profile(z*z,radius,np.arange(0,121,20)),
  [np.mean(z*b) for b in (z.T,z[::-1],z[:,::-1],z[::-1,::-1])],
  np.percentile(a,[5,50,95]),np.asarray(thumb).std(axis=2).mean()])
f=np.asarray(features)
f=np.clip((f-f.mean(0))/(f.std(0)+1e-6),-3,3)
rng=np.random.default_rng(177)
centers=f[rng.choice(len(f),64,replace=False)]
for _ in range(20):
 dist=((f[:,None]-centers)**2).sum(2)
 groups=dist.argmin(1)
 centers=np.array([f[groups==i].mean(0) if (groups==i).any() else c for i,c in enumerate(centers)])
anchors=[int(np.where(groups==i,dist[:,i],np.inf).argmin()) for i in range(64)]
assert len(set(anchors))==64
def panel(name,ids,n):
 image=Image.new('RGB',(146*n,146*n),'#252525')
 for k,i in enumerate(ids):image.paste(thumbs[i],(146*(k%n),146*(k//n)))
 image.save(out/(name+'.jpg'),quality=92)
 return [rows[i]['sha'] for i in ids]
# Every keeper once per rotation before padding the final panel.
order=rng.permutation(len(rows))
panels=[panel(str(k//100),np.take(order,np.arange(k,k+100),mode='wrap'),10) for k in range(0,len(order),100)]
assert len(set(sum(panels,[])))==len(rows)
(out/'index.json').write_text(json.dumps(dict(anchors=panel('anchors',anchors,8),panels=panels,total=len(rows))))
