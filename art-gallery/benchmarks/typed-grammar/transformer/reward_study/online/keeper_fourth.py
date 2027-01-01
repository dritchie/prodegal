"""Frozen TIPS attention head ablation weight sweep. Run from balanced via keeper_tipsgain.sh."""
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
from grammar_patches import tips,mid,sig
w=torch.tensor(np.load('fits/linear-False-0.npy')[:-1].reshape(5,2,768),device='cuda',dtype=torch.float32)/math.sqrt(10)
settings=[(1.,1.),(.8,1.),(1.2,1.),(1.,.8),(1.,1.2)]
def sweep(u,j,ref):
    layers=sig.vision_model.encoder.layers if j else tips.blocks
    def mask(h,g):
        def hook(mod,args):
            z=args[0].clone()
            z[:,:,h*64:(h+1)*64]*=g
            return (z,)
        return hook
    hooks=[layers[10].self_attn.out_proj.register_forward_pre_hook(mask(7,0)),layers[11].self_attn.out_proj.register_forward_pre_hook(mask(9,0))] if j else [layers[11].attn.proj.register_forward_pre_hook(mask(5,.5))]
    att=layers[3].self_attn.out_proj if j else layers[3].attn.proj
    values=[]
    with torch.autocast('cuda',dtype=torch.float16):
        for a,b in settings:
            ha=att.register_forward_hook(lambda m,x,y:y*a)
            hb=layers[3].mlp.fc2.register_forward_hook(lambda m,x,y:y*b)
            mid.clear()
            try:v=sig(u*2-1).last_hidden_state if j else tips(u)[2]
            finally:ha.remove();hb.remove()
            assert len(mid)==4
            feat=torch.stack([F.normalize(v.float().mean(1),dim=1),*mid],1)
            values.append(((feat-ref)*w[:,j]).sum((1,2)))
    for h in hooks:h.remove()
    return torch.stack(values,1).cpu().numpy()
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
ev=np.load('../keeper-within/results.npz')['ev']
out=np.zeros((30088,2,5),np.float32)
for j,size in [(1,224),(0,448)]:
    start=0
    for n,(p,keys,features) in enumerate(shards()):
        idx=np.flatnonzero(np.isin(np.arange(start,start+len(keys)),ev))
        start+=len(keys)
        if not len(idx):continue
        path=cache/f'{j}-{n}.npz'
        if not path.exists():
            batches=[]
            with zipfile.ZipFile(p) as z:
                for i in range(0,len(idx),12):
                    sub=idx[i:i+12]
                    imgs=[Image.open(io.BytesIO(z.read(keys[k].replace('448/',f'{size}/')))).convert('RGB').resize((size,size),Image.Resampling.BILINEAR) for k in sub]
                    u=torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255
                    ref=torch.tensor(features[sub].reshape(-1,5,2,768)[:,:,j],device='cuda').float()*math.sqrt(10)
                    batches.append(sweep(u,j,ref))
            d=np.concatenate(batches)
            assert np.isfinite(d).all()
            np.savez(cache/'tmp.npz',idx=idx,d=d)
            (cache/'tmp.npz').replace(path)
        row=np.load(path)
        np.testing.assert_array_equal(row['idx'],idx)
        out[start-len(keys)+idx,j]=row['d']
        if n%10==0:print(j,n,file=sys.stderr,flush=True)
    assert start==30088
np.savez(sys.stdout.buffer,settings=settings,ev=ev,d=out[ev])
