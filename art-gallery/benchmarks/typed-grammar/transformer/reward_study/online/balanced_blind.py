"""Score the two archived blind studies with the final frozen fits."""
from PIL import Image
from pathlib import Path
import time,io,zipfile,math
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from grammar_patches import mid,tips,sig
from grammar_dino import DinoDPP,REV
from transformers import Dinov2Model
net=DinoDPP.__new__(DinoDPP)
net.model=Dinov2Model.from_pretrained(Path('dino')/REV,local_files_only=True).cuda().eval()
src=Path('head_bench_extract.py').read_text()
exec(src[src.index('@torch.inference_mode()'):src.index('def process')])
d=Path('fits')
def tensor(x):return torch.as_tensor(x,device='cuda',dtype=torch.float32)
base=np.load('grammar_active3/combo_moe10-0.npz')
basis=tensor(base['basis'])
src=Path('head_bench_fit.py').read_text()
exec(src[src.index('def augment'):src.index('# Full-batch training')])
xs=[];ds=[]
for j,file in enumerate(['head-bench/old.zip','blind6000/images.zip']):
    with zipfile.ZipFile(file) as z:
        for i in range(0,1500,12):
            path=Path(f'blind-{j}-{i}.npz')
            if not path.exists():
                imgs=[Image.open(io.BytesIO(z.read(str(k)))).convert('RGB') for k in range(i,i+12)]
                np.savez('blind.tmp.npz',x=extract(imgs),di=net.encode(imgs))
                Path('blind.tmp.npz').replace(path)
            with np.load(path) as a:xs.append(a['x']);ds.append(a['di'])
x=tensor(np.concatenate(xs))-tensor(base['center'])
di=(F.normalize(tensor(np.concatenate(ds)),dim=1)-tensor(np.load('di-center.npy')))/math.sqrt(2)
out={}
with torch.no_grad():
 for b in [False,True]:
    for k in ['linear','base','control','spectral','tips','siglip','dino','gaussian','tanh','spline']:
        vals=[]
        for seed in range(1 if k in ('tips','siglip','dino') else 3):
            h=x
            file=d/f'{k}-{b}-{seed}'
            if k=='linear':
                vals.append(augment(h,.1)@tensor(np.load(file.with_suffix('.npy'))))
                continue
            if k in ('base','control','spectral'):model=Expert(seed)
            elif k in ('tips','siglip','dino'):
                h=di if k=='dino' else x.view(len(x),5,2,768)[:,:,int(k=='siglip')].flatten(1).contiguous()
                model=nn.Sequential(nn.Linear(h.shape[1],1),nn.Flatten(0))
            else:model=Projection(k)
            if k=='base':
                u=tensor(np.load(file.with_suffix('.npy')))
                model.w.copy_(u[:7681]);model.a.copy_(u[7681:].view_as(model.a))
            else:model.load_state_dict(torch.load(file.with_suffix('.pt'),weights_only=True))
            vals.append(model.cuda().eval()(h))
        out[f'{k}-{b}']=torch.stack(vals).mean(0).cpu().numpy()
np.savez('blind-results.npz',**out)
