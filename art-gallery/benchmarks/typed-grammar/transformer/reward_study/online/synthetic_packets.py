"""Sample unseen pre-cutoff comparisons, excluding all human ballot images."""
from judge_packets import root,read,train,data,base,photo,row
from pathlib import Path
import numpy as np,hashlib,json
from PIL import Image,ImageDraw
d=Path('online/synthetic1275')
d.mkdir(exist_ok=True)
def norm(x):return x/np.linalg.norm(x,axis=-1,keepdims=True)
def collect():
 prior={Path(k).name for f in root.glob('online-*/groups.json') for r in read(f) for k in r['images']}
 paths=[];tips=[];sig=[];seen=set()
 def add(p,x,v):
  h=hashlib.sha256(Image.open(p).convert('RGB').tobytes()).hexdigest()[:20]
  if h in prior or h in seen:return
  seen.add(h);paths.append(str(p));tips.append(x);sig.append(v)
 for step in [1275,1025]:
  path=Path(f'online/blind{step}')
  for s in [0,step]:
   for b in range(3):
    z=np.load(path/f'{s}-{b}.npz')
    for i,x,v in zip(z['valid'],z['tips'],z['sig'],strict=True):add(path/f'{s}-{b}-{i}.webp',x,v)
 for n in range(10,0,-1):
  for path in sorted(Path(f'online/round{n}').glob('online*.*')):
   for f in sorted(path.glob('features-*.npz')):
    batch=f.stem.split('-')[1]
    if not any(path.glob(batch+'-*.webp')):continue
    z=np.load(f)
    for i,x,v in zip(z['valid'],z['tips'],z['sig'],strict=True):
     p=path/f'{batch}-{i}.webp'
     if p.exists():add(p,x,v)
 return np.array(paths),norm(np.array(tips,dtype=float)),norm(np.array(sig,dtype=float))
def prepare():
 paths,x,v=collect()
 h=np.load('online/feedback/train.npy')[:2400]
 # Use only feature similarity for de-duplication. No held-out ratings.
 free=(x@h.T).max(1)<.985
 print(len(paths),sum(free),flush=True)
 proto=np.load(next(Path('online/round1/rloo.rWm79o/styles').glob('*.npz')))
 style=(v@norm(proto['text'].mean(1)).T).argmax(1)
 rng=np.random.default_rng(6284)
 print(np.bincount(style[free]),flush=True)
 groups=[]
 for _ in range(360):
  for attempt in range(200):
   weights=np.bincount(style[free],minlength=5).astype(float)
   weights[weights<4]=0
   t=rng.choice(5,p=weights/weights.sum())
   pool=np.flatnonzero(free&(style==t))
   anchor=int(rng.choice(pool[:min(850,len(pool))]))
   group=[anchor]
   for j in range(3):
    dist=1-v[pool]@v[group].T
    ok=np.flatnonzero(dist.min(1)>.085)
    if not len(ok):break
    group.append(int(rng.choice(pool[ok[dist[ok].mean(1).argsort()[:16]]])))
   if len(group)==4:break
  assert len(group)==4
  free[(x@x[group].T).max(1)>.985]=False
  groups.append(group)
 assert len(set(np.ravel(groups)))==1440
 paths=paths[groups];x=x[groups];styles=style[groups][:,0]
 earlier=[r for n in train[1:] for r in data(n,'results')]
 exemplars=[]
 for z in x:
  sim=h[160:1920].reshape(-1,4,768)@z.T
  exemplars.append(int((sim.max(1).mean(1)+sim.max(2).mean(1)).argmax()))
 np.savez(d/'inputs.npz',paths=paths,x=x,style=styles,examples=exemplars)
 print('selected',np.bincount(styles),flush=True)
 for a in range(3):
  dest=d/str(a);dest.mkdir(exist_ok=True)
  key=[]
  for page in range(90):
   im=Image.new('RGB',(1300,1380),'#252525')
   ex=Image.new('RGB',(700,800),'#252525')
   for j in range(4):
    i=orders[a][4*page+j]
    perm=rng.permutation(4).tolist()
    key.append([int(i),perm])
    r=earlier[exemplars[i]]
    label=r['reason'] or 'BEST '+ 'ABCD'[r['images'].index(r['best'])]+'    WORST '+'ABCD'[r['images'].index(r['worst'])]+('    KEEPER' if r['keep'] else '    NO KEEPER')
    row(ex,j*200,r['images'],str(len(key))+'    '+label,170)
    for l,k in enumerate(perm):
     ImageDraw.Draw(im).text((4+l*325,j*345+2),str(len(key))+'  '+'ABCD'[l],fill='white')
     im.paste(Image.open(paths[i,k]).convert('RGB').resize((320,320),Image.Resampling.LANCZOS),(4+l*325,j*345+20))
   im.save(dest/f'{page:02}.jpg',quality=95)
   ex.save(dest/f'e{page:02}.jpg',quality=93)
  (d/f'key{a}.json').write_text(json.dumps(key))
  print('order',a,flush=True)
orders=[np.random.default_rng(8160+i).permutation(360) for i in range(3)]
if __name__=='__main__':prepare()
