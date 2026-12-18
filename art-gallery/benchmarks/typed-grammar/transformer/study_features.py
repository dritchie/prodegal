"""Run from ~/prodegal with the RLOO modules on PYTHONPATH. Read a ZIP on stdin."""
import io, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from transformers import SiglipVisionModel
import rl_artclip

torch.set_num_threads(2)
model=SiglipVisionModel.from_pretrained('models/neighbor-pinned/75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2',local_files_only=True).eval().cuda()
proto=np.load(next(Path('runs/rloo.rWm79o/styles').glob('*.npz')))
text=proto['text'].mean(1)
text/=np.linalg.norm(text,axis=1,keepdims=True)
archive=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
ids=archive.namelist()
features=[]
scores=[]
with torch.inference_mode():
    for i in range(0,len(ids),16):
        batch=[Image.open(io.BytesIO(archive.read(k))).convert('RGB') for k in ids[i:i+16]]
        scores.extend(rl_artclip.features([np.asarray(im.resize((224,224),Image.Resampling.BICUBIC)) for im in batch]).tolist())
        x=np.stack([np.asarray(im.resize((224,224),Image.Resampling.BILINEAR)) for im in batch])
        x=torch.from_numpy(x).cuda().permute(0,3,1,2).float()/127.5-1
        features.append(torch.nn.functional.normalize(model(pixel_values=x).pooler_output.float(),dim=-1).cpu().numpy())
x=np.concatenate(features)
p=np.exp((x@text.T)*float(proto['scale']))
out=io.BytesIO()
np.savez_compressed(out,ids=ids,x=x,p=p/p.sum(1,keepdims=True),scores=scores)
sys.stdout.buffer.write(out.getvalue())
