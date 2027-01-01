"""Extract SigLIP block 8 and final 14x14 tokens. Rebuildable, atomic cache."""
import io,zipfile,sys,math
import torch,numpy as np
from torch.nn import functional as F
from PIL import Image
from pathlib import Path
from transformers import SiglipVisionModel
torch.set_num_threads(1)
torch.cuda.set_per_process_memory_fraction(.2)
torch.set_grad_enabled(False)
model=SiglipVisionModel.from_pretrained('sig',local_files_only=True).eval().cuda().vision_model
mid=[]
model.encoder.layers[7].register_forward_hook(lambda m,a,v:mid.append(v[0] if isinstance(v,tuple) else v))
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
        for i in range(0,len(keys),12):
            imgs=[Image.open(io.BytesIO(z.read(k))).convert('RGB').resize((224,224),Image.Resampling.BILINEAR) for k in keys[i:i+12]]
            yield torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255*2-1
dest=Path('../keeper-spatial/tokens')
dest.mkdir(parents=True,exist_ok=True)
count=0
for n,(p,keys,x) in enumerate(shards()):
    path=dest/f'{n:03}.npy'
    count+=len(keys)
    if path.exists():
        assert np.load(path,mmap_mode='r').shape==(len(keys),196,2,768)
        continue
    out=np.empty((len(keys),196,2,768),dtype=np.float16)
    ref=x.reshape(-1,5,2,768)[:,[0,2],1]*math.sqrt(10)
    for i,u in enumerate(batches(p,keys)):
        mid.clear()
        v=model(u.clone()).last_hidden_state
        h=F.layer_norm(mid[0],(768,))
        t=torch.stack([v,h],2).contiguous()
        verify=F.normalize(t.mean(1),dim=2).cpu().numpy()
        np.testing.assert_allclose(verify,ref[i*12:i*12+len(u)],rtol=0,atol=.0002,equal_nan=False)
        out[12*i:12*i+len(u)]=t.half().cpu().numpy()
    check=out.mean(axis=1,dtype=np.float32)
    check/=np.linalg.norm(check,axis=-1,keepdims=True)
    np.testing.assert_allclose(check,ref,rtol=0,atol=.001,equal_nan=False)
    err=np.max(np.abs(check-ref))
    np.save(dest/'tmp.npy',out)
    (dest/'tmp.npy').replace(path)
    if n%10==0:print(n,count,float(err),flush=True)
assert count==30088
