"""Two passes over frozen SigLIP. Run via keeper_rank1.sh from online/."""
import io,sys,zipfile,hashlib,math
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from torch.nn import functional as F
from transformers import SiglipVisionModel

torch.set_num_threads(2)
torch.cuda.set_per_process_memory_fraction(.18)
torch.set_grad_enabled(False)
model=SiglipVisionModel.from_pretrained('sig',local_files_only=True).eval().cuda().vision_model
w=np.load('fits/linear-False-0.npy').astype('f')
head=torch.tensor(w[:-1].reshape(5,2,768)[0,1].copy(),device='cuda')/math.sqrt(10)
center=np.load('grammar_active3/combo_moe10-0.npz')['center']
captured={}
def tap(module,args,result):
    captured['hidden']=args[0]
def last(module,args,result):
    captured['residual']=args[0]
model.encoder.layers[-1].mlp.fc2.register_forward_hook(tap)
model.post_layernorm.register_forward_hook(last)
def features(u):
    v=model(u).last_hidden_state
    return captured['hidden'],captured['residual'],F.normalize(v.mean(1),dim=1)@head

def shards():
    for j,name in enumerate(['grammar_bench','grammar_active','grammar_active2','grammar_active3']):
        f=Path(name)
        ids=np.load(f/('labels.npz' if j else 'split.npz'))['ids']
        for i in range(0,len(ids),256):
            p=f/f'{i//256:03}.npz'
            z=np.load(p)
            np.testing.assert_array_equal(z['ids'],ids[i:i+256])
            yield p.with_suffix('.zip'),['224/'+str(k) for k in z['ids']],z['x']
    for j,p in enumerate(['head-bench/old.zip','blind6000/images.zip']):
        for i in range(0,1500,120):
            end=min(1500,i+120)
            yield p,list(map(str,range(i,end))),np.concatenate([np.load(f'blind-{j}-{k}.npz')['x'] for k in range(i,end,12)])
def batches(p,keys):
    with zipfile.ZipFile(p) as z:
        for i in range(0,len(keys),32):
            imgs=[Image.open(io.BytesIO(z.read(k))).convert('RGB').resize((224,224),Image.Resampling.BILINEAR) for k in keys[i:i+32]]
            yield torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255*2-1
def collect():
    cache=Path('rank1-means-v1')
    cache.mkdir(exist_ok=True)
    rows=[]
    for n,(p,keys,x) in enumerate(shards()):
        path=cache/f'{n}.npz'
        if not path.exists():
            a=[]
            for u in batches(p,keys):
                h,r,s=features(u)
                a.append((h.mean(1).cpu().numpy(),r.mean(1).cpu().numpy(),s.cpu().numpy()))
            h,r,q=map(np.concatenate,zip(*a))
            err=abs(q-x[:,768:1536]@w[768:1536])
            assert err.max()<.001,err.max()
            scores=(x-center)@w[:-1]+.1*w[-1]
            np.savez(cache/'tmp.npz',h=h,r=r,s=scores,err=err)
            (cache/'tmp.npz').replace(path)
        if n%10==0:print('means',n,file=sys.stderr,flush=True)
        rows.append(dict(np.load(path)))
    return {k:np.concatenate([a[k] for a in rows]) for k in rows[0]}
stats=collect()
