"""Frozen TIPS attention head ablation weight sweep. Run from balanced via keeper_tipscut.sh."""
import io,sys,zipfile,itertools,hashlib,math
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from torch.nn import functional as F
from transformers import SiglipVisionModel

torch.set_num_threads(2)
torch.cuda.set_per_process_memory_fraction(.19)
torch.set_grad_enabled(False)
from grammar_patches import tips,mid
layer=tips.blocks[-1]
assert layer.attn.num_heads==12
w=torch.tensor(np.load('fits/linear-False-0.npy')[:-1].reshape(5,2,768)[0,0].copy(),device='cuda',dtype=torch.float32)/math.sqrt(10)
settings=list(range(-1,12))
def sweep(images,ref):
    mid.clear()
    saved=[]
    hooks=[m.register_forward_pre_hook(lambda mod,args:saved.append(args[0])) for m in (layer,layer.attn.proj)]
    try:
        with torch.autocast('cuda',dtype=torch.float16):
            last=tips(images)[2]
    finally:
        for hook in hooks:hook.remove()
    x,heads=saved
    def score(v):return F.normalize(v.float().mean(1),dim=1)@w
    values={-1:score(last)}
    with torch.autocast('cuda',dtype=torch.float16):
        for j in range(-1,12):
            z=heads.clone()
            if j>=0:z[:,:,64*j:64*(j+1)]=0
            u=x+layer.ls1(layer.attn.proj(z))
            v=tips.norm(u+layer.ls2(layer.mlp(layer.norm2(u))))[:,tips.num_register_tokens+1:]
            if j==-1:torch.testing.assert_close(v,last,atol=.001,rtol=.001)
            else:values[j]=score(v)
    result=torch.stack([values[k] for k in settings],1).float().cpu().numpy()
    assert np.isfinite(result).all()
    return result-result[:,:1],result[:,0]-ref

cache=Path('blocks-'+hashlib.sha256(Path(sys.argv[0]).read_bytes()).hexdigest()[:12])
cache.mkdir(exist_ok=True)
def shards():
    for j,name in enumerate(['grammar_bench','grammar_active','grammar_active2','grammar_active3']):
        f=Path(name)
        ids=np.load(f/('labels.npz' if j else 'split.npz'))['ids']
        for i in range(0,len(ids),256):
            p=f/f'{i//256:03}.npz'
            z=np.load(p)
            np.testing.assert_array_equal(z['ids'],ids[i:i+256])
            yield p.with_suffix('.zip'),['448/'+str(k) for k in z['ids']],z['x']
    for j,p in enumerate(['head-bench/old.zip','blind6000/images.zip']):
        for i in range(0,1500,120):
            end=min(1500,i+120)
            yield p,list(map(str,range(i,end))),np.concatenate([np.load(f'blind-{j}-{k}.npz')['x'] for k in range(i,end,12)])
rows=[]
for n,(p,keys,features) in enumerate(shards()):
    path=cache/f'{n}.npz'
    if not path.exists():
        ref=(features.reshape(-1,5,2,768)[:,0,0]*w.cpu().numpy()).sum(1)*math.sqrt(10)
        batches=[]
        with zipfile.ZipFile(p) as z:
            for i in range(0,len(keys),12):
                imgs=[Image.open(io.BytesIO(z.read(k))).convert('RGB').resize((448,448),Image.Resampling.BILINEAR) for k in keys[i:i+12]]
                u=torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255
                batches.append(sweep(u,ref[i:i+12]))
        d,e=map(np.concatenate,zip(*batches))
        if n%10==0:print(n,float(abs(e).max()),file=sys.stderr,flush=True)
        assert abs(e).max()<.1
        np.savez(cache/'tmp.npz',d=d,e=e)
        (cache/'tmp.npz').replace(path)
    rows.append(dict(np.load(path)))
np.savez(sys.stdout.buffer,settings=settings,**{k:np.concatenate([r[k] for r in rows]) for k in ['d','e']})
