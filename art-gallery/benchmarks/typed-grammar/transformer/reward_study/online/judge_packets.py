"""Build anonymous, counterbalanced judge packets. Uses no held-out votes."""
from pathlib import Path
import json,numpy as np,sys
from PIL import Image,ImageDraw
root=Path('../../../../dist/graph-training/rloo')
base=Path('online/judge1775')
base.mkdir(exist_ok=True)
read=lambda p:json.loads(p.read_text())
train=[f'{i:02}' for i in range(7)]+['blind275','blind525','blind775','blind1025','blind1275']
test=['blind1525','adaptive1525','blind1775']
def data(n,k):return read(root/f'online-{n}/{k}.json')
def photo(k):
 p=root/k
 f=p.parent/'detail'/(p.name+'.webp')
 if not f.exists():f=p.with_suffix('.webp')
 return Image.open(f).convert('RGB')
def row(sheet,y,images,label,size):
 ImageDraw.Draw(sheet).text((6,y+2),label,fill='white')
 for j,k in enumerate(images):
  sheet.paste(photo(k).resize((size,size),Image.Resampling.LANCZOS),(4+j*(size+5),y+20))
def build():
 tests=[g['images'] for name in test for g in data(name,'groups')]
 assert len(tests)==120
 for a in range(3):
  d=base/str(a)
  d.mkdir(exist_ok=True)
  rng=np.random.default_rng(7543+a)
  key=[]
  for page in range(30):
   im=Image.new('RGB',(1300,1380),'#252525')
   for j,i in enumerate(order[a][page*4:page*4+4]):
    perm=rng.permutation(4).tolist()
    key.append([int(i),perm])
    row(im,j*345,[tests[i][k] for k in perm],str(len(key))+'    A                                      B                                      C                                      D',320)
   im.save(d/f'{page:02}.jpg',quality=95)
  (base/f'key{a}.json').write_text(json.dumps(key))
  print(a,flush=True)
def examples():
 x=np.load('online/feedback/train.npy')[:2400].reshape(600,4,-1)
 earlier=[r for n in train[1:] for r in data(n,'results')]
 assert len(earlier)==440
 assert all([r['images'] for r in data(n,'results')]==[g['images'] for g in data(n,'groups')] for n in train[1:])
 assert not {Path(k).name for r in earlier for k in r['images']} & {Path(k).name for n in test for g in data(n,'groups') for k in g['images']}
 def label(r):
  if r['reason']:return r['reason'].upper()
  return 'BEST '+ 'ABCD'[r['images'].index(r['best'])]+'    WORST '+'ABCD'[r['images'].index(r['worst'])]+('    KEEPER' if r['keep'] else '    NO KEEPER')
 for a in range(3):
  d=base/str(a)
  for page in range(30):
   im=Image.new('RGB',(700,800),'#252525')
   for j,i in enumerate(order[a][page*4:page*4+4]):
    sim=(x[40:480]@x[480+i].T)
    metric=sim.max(1).mean(1)+sim.max(2).mean(1)
    r=earlier[int(metric.argmax())]
    row(im,j*200,r['images'],f'Example for {page*4+j+1}    '+label(r),170)
   im.save(d/f'e{page:02}.jpg',quality=93)
 rng=np.random.default_rng(720)
 for kind in ['keep','equal','reject','rank']:
  items=[r for r in earlier if ('keep' if r['keep'] else r['reason'] or 'rank')==kind]
  im=Image.new('RGB',(720,1200),'#252525')
  for j,i in enumerate(rng.choice(len(items),6,replace=False)):
   r=items[i]
   row(im,j*200,r['images'],label(r),175)
  im.save(base/(kind+'.jpg'),quality=93)
order=[np.random.default_rng(787+i).permutation(120) for i in range(3)]
if __name__=='__main__':
 build()
 examples()
