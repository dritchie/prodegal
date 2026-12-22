"""Isolated Endymion benchmark. Run with the training PYTHONPATH and this directory first."""
from pathlib import Path
import gzip,json,time,hashlib
import numpy as np,torch
from torch.nn import functional as F
from PIL import Image
from rl_render import Worker
from probe_extract import net

root=Path(__file__).resolve().parent
with gzip.open(root/'inputs.gz','rt') as f:rows=json.load(f)
torch.set_num_threads(2)
tips,s=net('TIPS')
sig,t=net('SigLIP2')
assert (s,t)==(448,224)
tips.eval().cuda()
sig.eval().cuda()
@torch.inference_mode()
def encode(images):
    result=[]
    for j in range(0,len(images),12):
        ims=[Image.fromarray(i) for i in images[j:j+12]]
        def resize(n):
            x=np.stack([np.asarray(im.resize((n,n),Image.Resampling.BILINEAR)) for im in ims])
            return (torch.from_numpy(x).cuda().float()/255).permute(0,3,1,2)
        a=F.normalize(tips(resize(448))[2].mean(1),dim=1)
        b=F.normalize(sig(pixel_values=resize(224)*2-1).last_hidden_state.float().mean(1),dim=1)
        result.append((torch.cat([a,b],1)/2**.5).cpu().numpy())
    return np.vstack(result)
for n in (192,224,256,320,384,448):
    w=Worker(n)
    try:
        warm=w.request([(j,r['graph']) for j,r in enumerate(rows[:8])])
        if isinstance(warm,str):raise RuntimeError(warm)
        assert warm.shape==(8,n,n,3)
        encode(warm)
        print('warm',n,flush=True)
        for start in range(0,len(rows),128):
            file=root/f'size-{n}-{start}.npz'
            if file.exists():continue
            part=rows[start:start+128]
            tick=time.monotonic()
            pix=w.render([(i,r['graph']) for i,r in enumerate(part)],part)
            render=time.monotonic()-tick
            ix=sorted(pix)
            assert len(ix)>.9*len(part)
            images=[pix[i] for i in ix]
            tick=time.monotonic()
            x=encode(images)
            elapsed=time.monotonic()-tick
            assert np.isfinite(x).all()
            same=sum(hashlib.sha256(pix[i].tobytes()).hexdigest()[:20]==part[i]['digest'] for i in ix)
            np.savez(file,x=x,ix=np.array(ix)+start,render=render,encode=elapsed,same=same)
            print(n,start,len(ix),round(render,2),round(elapsed,2),same,flush=True)
            if start==0:
                for i in ix[:6]:Image.fromarray(pix[i]).save(root/f'example-{n}-{i}.webp',lossless=True)
    finally:w.close()
