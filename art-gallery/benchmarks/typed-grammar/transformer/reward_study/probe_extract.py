"""Run from ~/prodegal on Endymion in runs/probe122."""
from pathlib import Path
import numpy as np, torch, io, zipfile, time, sys, hashlib
from PIL import Image
from transformers import Dinov2Model,SiglipVisionModel
d=Path(__file__).resolve().parent
z=zipfile.ZipFile(d/'probe.zip')
torch.set_num_threads(2)
def net(kind):
    if kind=='DINOv2':
        return Dinov2Model.from_pretrained('models/neighbor-pinned/f9e44c814b77203eaa57a6bdbbd535f21ede1415',local_files_only=True),224
    if kind=='SigLIP2':
        return SiglipVisionModel.from_pretrained('models/neighbor-pinned/75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2',local_files_only=True),224
    if kind=='Art':
        import rl_artclip as art
        return art,224
    assert hashlib.sha256((d/'image_encoder.py').read_bytes()).hexdigest()=='7e8194f1c93d002cdd96c60bdb3ac71443dc669eb172478a6178992c83828c53'
    import image_encoder
    model=image_encoder.vit_base(img_size=448,patch_size=14,ffn_layer='mlp',block_chunks=0,init_values=1.,interpolate_antialias=True,interpolate_offset=0.)
    ck=np.load(next(d.glob(('v1' if kind=='TIPS' else 'v2')+'-*.pt')))
    model.load_state_dict({k:torch.from_numpy(ck[k]) for k in ck})
    return model,448
@torch.no_grad()
def run(kind):
    model,size=net(kind)
    if kind!='Art':model.eval().cuda()
    batch=12 if size==448 else 24
    chunks=[]
    start=time.monotonic()
    for i in range(0,len(z.namelist()),batch):
        mode=Image.Resampling.BICUBIC if kind in ('DINOv2','Art') else Image.Resampling.BILINEAR
        images=[np.asarray(Image.open(io.BytesIO(z.read(k))).convert('RGB').resize((size,size),mode)) for k in z.namelist()[i:i+batch]]
        x=torch.from_numpy(np.stack(images)).cuda().float()/255.
        if kind=='DINOv2':
            x=(x-x.new_tensor([.485,.456,.406]))/x.new_tensor([.229,.224,.225])
            h=model(x.permute(0,3,1,2)).last_hidden_state
            f=[h[:,0],h[:,1:].mean(1)]
        elif kind=='SigLIP2':
            h=model((x*2-1).permute(0,3,1,2))
            f=[h.pooler_output,h.last_hidden_state.mean(1)]
        elif kind=='Art':
            f=[]
            norm=model.norm
            def tap(x,k):
                y=norm(x,k)
                if k=='ln_post':f.append(y)
                return y
            model.norm=tap
            try:model.features(images)
            finally:model.norm=norm
        else:
            a,b,h=model(x.permute(0,3,1,2))
            f=[a[:,0],b[:,0],h.mean(1)]
        chunks.append(torch.stack(f,1).cpu().numpy())
    v=np.concatenate(chunks)
    assert np.isfinite(v).all() and v.ndim==3 and len(v)==1552
    np.save(d/(kind+'.npy'),v)
    print(kind,v.shape,time.monotonic()-start,flush=True)
for kind in sys.argv[1:]:
    try:run(kind)
    except Exception:
        import traceback
        traceback.print_exc()
