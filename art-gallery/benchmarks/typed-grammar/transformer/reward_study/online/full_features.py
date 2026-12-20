"""Extract frozen TIPS or SigLIP2 features from the actual native ballot renders."""
import hashlib,io,json,shlex,subprocess,sys,zipfile
from pathlib import Path
from PIL import Image
import numpy as np

ENCODE="""
from probe_extract import net
import torch,numpy as np,io,sys,zipfile
from PIL import Image
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
kind=ENCODER_NAME
model,size=net(kind)
assert size==ENCODER_SIZE
model.eval().cuda()
vectors=[]
with torch.inference_mode():
    for i in range(0,len(z.namelist()),12):
        x=np.stack([np.asarray(Image.open(io.BytesIO(z.read(k))).convert('RGB')) for k in z.namelist()[i:i+12]])
        x=torch.from_numpy(x).cuda().float()/255
        if kind=='TIPS':
            h=model(x.permute(0,3,1,2))[2].mean(1)
        else:
            h=model((x*2-1).permute(0,3,1,2)).last_hidden_state.mean(1)
        vectors.append(torch.nn.functional.normalize(h,dim=1).cpu().numpy())
buf=io.BytesIO()
np.save(buf,np.concatenate(vectors))
sys.stdout.buffer.write(buf.getvalue())
"""

def extract(d,folder,keys,encoder='TIPS'):
    size,filename={'TIPS':(448,'full_features.npz'),'SigLIP2':(224,'sig.npz')}[encoder]
    code=ENCODE.replace('ENCODER_NAME',repr(encoder)).replace('ENCODER_SIZE',str(size))
    packed=io.BytesIO()
    hashes=[]
    with zipfile.ZipFile(packed,'w') as z:
        for key in keys:
            file=folder/(key+'.webp')
            hashes.append(hashlib.sha256(file.read_bytes()).hexdigest())
            with Image.open(file) as im:
                assert im.size==(900,900)
                buf=io.BytesIO()
                im.convert('RGB').resize((size,size),Image.Resampling.BILINEAR).save(buf,'WEBP',lossless=True,method=1)
                z.writestr(key,buf.getvalue())
    cmd='cd ~/prodegal && PYTHONPATH=tools/quant-packages:src/rloo.rWm79o:runs/probe122 HF_HUB_OFFLINE=1 envs/title-lora/bin/python -c '+shlex.quote("exec("+repr(code.replace("    ","\t"))+")")
    raw=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd],input=packed.getvalue())
    x=np.load(io.BytesIO(raw))
    assert x.shape==(len(keys),768) and np.allclose(np.linalg.norm(x,axis=1),1)
    np.savez(d/filename,x=x,keys=keys,hashes=hashes)
    print('Full-render features',x.shape,flush=True)

if __name__=='__main__':
    d=Path('online/fresh00')
    extract(d,d/'full',np.load(d/'features.npz')['keys'])
