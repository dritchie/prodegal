"""Recreate the original Low comparisons, with the same nearest historical examples."""
from judge_packets import *
import subprocess,shutil
from review_pixels import render
followup='--remaining' in sys.argv
d=Path('online/highres80' if followup else 'online/highres1775')
start,end=(0,80) if followup else (80,120)
d.mkdir(exist_ok=True)
x=np.load('online/feedback/train.npy')[:2400].reshape(600,4,-1)
earlier=[r for n in train[1:] for r in data(n,'results')]
targets=[g for n in test for g in data(n,'groups')][start:end]
cache={}
req={}
def lookup(i):
 sim=x[40:480]@x[480+i].T
 j=int((sim.max(1).mean(1)+sim.max(2).mean(1)).argmax())
 name=train[1+j//40]
 folder=Path('online')/(name if name.startswith('blind') else 'round'+str(int(name)))
 files=read(folder/'plan.json')[j%40]['files']
 r=earlier[j]
 for k,f in zip(r['images'],files,strict=True):
  img=root/k
  detail=img.parent/'detail'/(img.name+'.webp')
  if detail.exists():continue
  old=Path('online/highres1775/detail')/(img.name+'.webp')
  if followup and old.exists():
   (d/'detail').mkdir(exist_ok=True)
   link=d/'detail'/old.name
   if not link.exists():link.hardlink_to(old)
   continue
  if f.startswith('anchors/'):
   req[img.name]=f.split('/')[1]
   continue
  path=folder/f
  b,num=path.name.rsplit('-',1)
  num=int(num)
  blind=name.startswith('blind')
  p=path.parent/(('' if blind else 'batch-')+b+'.json')
  if p not in cache:cache[p]=read(p)
  batch=cache[p]
  index=batch.get('start',20000000+128*sum(map(int,b.split('-'))))+num if blind else batch['rows'][num]['index']
  req[img.name]=dict(ids=batch['ids'][num],temp=1,index=index)
 return r
examples=[lookup(i) for i in range(start,end)]
(d/'requests.json').write_text(json.dumps(req))
print(len(req),[a for a in req.values() if isinstance(a,str)],flush=True)
if not (d/'graphs.json').exists():
 gateway=['python3','../../../title-lora/cuda/remote.py']
 import shlex
 names=[v for v in req.values() if isinstance(v,str)]
 if names:
  src=f'''import json;print(json.dumps({{k:next(r['ids'] for r in json.load(open('runs/selection85/'+k.rsplit('-',1)[0]+'.json')) if r['id']==k) for k in {names!r}}}))'''
  anchors=json.loads(subprocess.check_output(gateway+['cd prodegal && python3 -c '+shlex.quote(src)]))
 for key,name in list(req.items()):
  if isinstance(name,str):
   a,b,i=map(int,name.split('-'))
   ids=anchors[name]
   req[key]=dict(ids=ids,temp=1,index=8000000+(100*a+b)*128+i)
 raw=subprocess.check_output(gateway+['cd prodegal && tools/node-v22.16.0-linux-x64/bin/node src/rloo.rWm79o/evaluate.mjs rollout'],input=(json.dumps(list(req.values()))+'\n').encode())
 graphs=json.loads(raw)
 assert all(g['index']==r['index'] for g,r in zip(graphs,req.values(),strict=True))
 (d/'graphs.json').write_text(json.dumps({k:g['graph'] for k,g in zip(req,graphs)}))
render(read(d/'graphs.json').items(),d/'detail')
def copy(k,out):
 p=root/k
 f=p.parent/'detail'/(p.name+'.webp')
 if not f.exists():f=d/'detail'/(p.name+'.webp')
 assert Image.open(f).size==(768,768)
 # PNG ensures the vision tool gets an explicit image MIME type.
 dest=d/'png'/(p.name+'.png')
 dest.parent.mkdir(exist_ok=True)
 if not dest.exists():Image.open(f).convert('RGB').save(dest,compress_level=1)
 if not out.exists():out.hardlink_to(dest)
 assert out.samefile(dest)
for a in range(3):
 key=[(i-start,perm) for i,perm in read(base/f'key{a}.json') if start<=i<end]
 assert sorted(i for i,_ in key)==list(range(end-start))
 folder=d/str(a)
 folder.mkdir(exist_ok=True)
 labels=[]
 for t,(i,perm) in enumerate(key):
  r=examples[i]
  for j,k in enumerate(r['images']):copy(k,folder/f'{t}-e{j}.png')
  for j,k in enumerate(perm):copy(targets[i]['images'][k],folder/f'{t}-q{j}.png')
  labels.append(r['reason'] or 'Best '+ 'ABCD'[r['images'].index(r['best'])]+' worst '+'ABCD'[r['images'].index(r['worst'])]+(' keeper' if r['keep'] else ' no keeper'))
 (folder/'labels.json').write_text(json.dumps(labels))
