"""Reconstruct the benchmark cache in an isolated sibling of the RL assets."""
import io,math,sys,time,zipfile
from pathlib import Path
import numpy as np
from PIL import Image
if sys.argv[1:]==['fetch']:
    import urllib.request,hashlib
    rev='f9e44c814b77203eaa57a6bdbbd535f21ede1415'
    for f,digest in [('config.json','f7ff4cfa73d2f70647dbf6950541ad25d73082d54c2e7e9bded160c7656b2a70'),('model.safetensors','d73036b56966966d07975d696bde331762f37297e2f095de8cea0040c3aa0841')]:
        p=Path('dino')/rev/f
        p.parent.mkdir(parents=True,exist_ok=True)
        if not p.exists():
            urllib.request.urlretrieve(f'https://huggingface.co/facebook/dinov2-base/resolve/{rev}/{f}','download.part')
            assert hashlib.sha256(Path('download.part').read_bytes()).hexdigest()==digest
            Path('download.part').replace(p)
    sys.exit()
import torch
from torch.nn import functional as F
from transformers import Dinov2Model
from grammar_patches import mid,tips,sig
from grammar_dino import DinoDPP,REV
net=DinoDPP.__new__(DinoDPP)
net.model=Dinov2Model.from_pretrained(Path('dino')/REV,local_files_only=True).cuda().eval()
torch.cuda.set_per_process_memory_fraction(.25)
torch.cuda.set_stream(torch.cuda.Stream(priority=0))
@torch.inference_mode()
def encode(file,ids):
    with zipfile.ZipFile(file) as z:
        rows=[];di=[]
        for i in range(0,len(ids),12):
            parts=[]
            for size in [448,224]:
                imgs=[Image.open(io.BytesIO(z.read(f'{size}/{k}'))).convert('RGB') for k in ids[i:i+12]]
                u=torch.from_numpy(np.stack(imgs)).cuda().float().permute(0,3,1,2)/255
                mid.clear()
                v=tips(u)[2] if size==448 else sig(u*2-1).last_hidden_state
                assert len(mid)==4
                parts.append(torch.stack([F.normalize(v.mean(1),dim=1),*mid],1))
            rows.append((torch.cat(parts,2).flatten(1)/math.sqrt(2)/math.sqrt(5)).cpu().numpy())
            di.append(net.encode(imgs))
        return np.concatenate(rows),np.concatenate(di)
for folder in ['grammar_active','grammar_active2','grammar_active3','grammar_bench']:
    ids=np.load(Path(folder)/('split.npz' if folder=='grammar_bench' else 'labels.npz'))['ids']
    for i in range(0,len(ids),256):
        file=Path(folder)/f'{i//256:03}.zip'
        output=file.with_suffix('.npz')
        if output.exists():continue
        while not file.exists():time.sleep(2)
        ix=ids[i:i+256]
        x,di=encode(file,ix)
        assert np.isfinite(x).all() and np.isfinite(di).all()
        np.savez('tmp.npz',ids=ix,x=x,di=di)
        Path('tmp.npz').replace(output)
        print(time.ctime(),file)
