"""Run in keeper12088 under portable/watch.py. Cache each independently verifiable shard."""
import sys,io,zipfile,gzip,math,json,time
sys.path.insert(0,'packages')
from pathlib import Path
import numpy as np,torch
from PIL import Image
from grammar_dino import DinoDPP
torch.set_num_threads(2)
d=Path('head-bench')
d.mkdir(exist_ok=True)
def save(p,**kw):
 t=p.with_suffix('.tmp.npz');np.savez(t,**kw);t.replace(p)
net=DinoDPP('.')
parts=[]
for j,name in enumerate(['','active1','active2','active3']):
 lab=np.load(['ballot.npz','grammar_active/labels.npz','grammar_active2/labels.npz','grammar_active3/labels.npz'][j])
 for k in range(0,len(lab['ids']),256):
    ids=lab['ids'][k:k+256]
    path=d/f'dino-{j}-{k}.npz'
    if not path.exists():
        with zipfile.ZipFile(Path(name)/f'{k//256:03}.zip') as z:
            images=[Image.open(io.BytesIO(z.read(f'224/{i}'))).convert('RGB') for i in ids]
        save(path,x=net.encode(images),ids=ids)
    block=np.load(path)
    np.testing.assert_array_equal(block['ids'],ids)
    parts.append(block['x'])
    if k%2048==0:print(time.ctime(),j,k)
save(d/'dino.npz',x=np.concatenate(parts))
from grammar_patches import tips,sig,mid,F
@torch.inference_mode()
def extract(images):
 parts=[]
 for size in [448,224]:
    arr=np.stack([np.asarray(im.resize((size,size),Image.Resampling.BILINEAR)) for im in images])
    u=torch.from_numpy(arr).cuda().float()/255
    mid.clear()
    v=tips(u.permute(0,3,1,2))[2] if size==448 else sig((u*2-1).permute(0,3,1,2)).last_hidden_state
    parts.append(torch.stack([F.normalize(v.mean(1),dim=1),*mid],1))
 return (torch.cat(parts,2).flatten(1)/math.sqrt(2)/math.sqrt(5)).cpu().numpy()
def process(name,files):
 blocks=[]
 for j in range(0,len(files),12):
    p=d/f'{name}-{j}.npz'
    if not p.exists():
        images=[Image.open(io.BytesIO(f())).convert('RGB') for f in files[j:j+12]]
        save(p,x=extract(images),di=net.encode(images))
    blocks.append(np.load(p))
    if j%240==0:print(name,j)
 save(d/f'{name}.npz',**{k:np.concatenate([a[k] for a in blocks]) for k in ['x','di']})
paths=[Path('pilot50/initial')]+[Path(f'pilot{n}/initial/eval{i}') for n in [50,250] for i in range(4)]
process('epoch',[ (p/f'{i}.webp').read_bytes for p in paths for i,r in enumerate(json.load(gzip.open(p/'rows.gz'))) if 'q' in r])
while not (d/'images.zip').exists():time.sleep(3)
with zipfile.ZipFile(d/'images.zip') as z:process('blind',[lambda i=i:z.read(str(i)) for i in range(1500)])
while not (d/'old.zip').exists():time.sleep(3)
with zipfile.ZipFile(d/'old.zip') as z:process('legacy',[lambda i=i:z.read(str(i)) for i in range(1500)])
print('complete')
