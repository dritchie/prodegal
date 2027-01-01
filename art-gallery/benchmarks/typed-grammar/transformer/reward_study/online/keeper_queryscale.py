"""Frozen SigLIP query projection weight sweep. Run from balanced via keeper_queryscale.sh."""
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
model=SiglipVisionModel.from_pretrained('sig',local_files_only=True).eval().cuda().vision_model
layers=model.encoder.layers
assert len(layers)==12
w=torch.tensor(np.load('fits/linear-False-0.npy')[:-1].reshape(5,2,768)[:,1].copy(),device='cuda',dtype=torch.float32)/math.sqrt(10)
settings=[(1.,1.),(.5,1.),(2.,1.),(1.,.5),(1.,2.),(.5,.5),(2.,2.),(.5,2.),(2.,.5)]
# Scaling the projected queries scales both the query weight and bias.
def run(layer,x,factor):
    h=layer.self_attn.q_proj.register_forward_hook(lambda mod,args,out:out*factor)
    try:return layer(x,None)[0]
    finally:h.remove()
def score(x,last):
    return F.normalize(F.layer_norm(x.float(),(768,)).mean(1),dim=1)@w[4]+F.normalize(model.post_layernorm(last.float()).mean(1),dim=1)@w[0]
def sweep(images,ref):
    # Output scaling is exactly scaling both weight and bias of out_proj / fc2.
    with torch.autocast('cuda',dtype=torch.float16):
        x=model.pre_layrnorm(model.embeddings(images)) if hasattr(model,'pre_layrnorm') else model.embeddings(images)
        for layer in layers[:10]:
            x=layer(x,None)[0]
        values={}
        for a in [1.,.5,2.]:
            v=run(layers[10],x,a)
            for b in [1.,.5,2.]:
                values[a,b]=score(v,run(layers[11],v,b))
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
            yield p.with_suffix('.zip'),['224/'+str(k) for k in z['ids']],z['x']
    for j,p in enumerate(['head-bench/old.zip','blind6000/images.zip']):
        for i in range(0,1500,120):
            end=min(1500,i+120)
            yield p,list(map(str,range(i,end))),np.concatenate([np.load(f'blind-{j}-{k}.npz')['x'] for k in range(i,end,12)])
rows=[]
for n,(p,keys,features) in enumerate(shards()):
    path=cache/f'{n}.npz'
    if not path.exists():
        ref=(features.reshape(-1,5,2,768)[:,[0,4],1]*w[[0,4]].cpu().numpy()).sum((1,2))*math.sqrt(10)
        batches=[]
        with zipfile.ZipFile(p) as z:
            for i in range(0,len(keys),32):
                imgs=[Image.open(io.BytesIO(z.read(k))).convert('RGB').resize((224,224),Image.Resampling.BILINEAR) for k in keys[i:i+32]]
                u=torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255
                batches.append(sweep(u*2-1,ref[i:i+32]))
        d,e=map(np.concatenate,zip(*batches))
        if n%10==0:print(n,float(abs(e).max()),file=sys.stderr,flush=True)
        assert abs(e).max()<.1
        np.savez(cache/'tmp.npz',d=d,e=e)
        (cache/'tmp.npz').replace(path)
    rows.append(dict(np.load(path)))
np.savez(sys.stdout.buffer,settings=settings,**{k:np.concatenate([r[k] for r in rows]) for k in ['d','e']})
