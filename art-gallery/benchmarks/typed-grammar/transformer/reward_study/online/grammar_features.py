"""Run in Kalachakra scratch with grammar_setup.sh dependencies."""
import torch,numpy as np,zipfile,io,time,hashlib
from pathlib import Path
from PIL import Image
from transformers import SiglipVisionModel
import image_encoder
torch.set_num_threads(3)
assert hashlib.sha256(Path('image_encoder.py').read_bytes()).hexdigest()=='7e8194f1c93d002cdd96c60bdb3ac71443dc669eb172478a6178992c83828c53'
tips=image_encoder.vit_base(img_size=448,patch_size=14,ffn_layer='mlp',block_chunks=0,init_values=1.,interpolate_antialias=True,interpolate_offset=0.)
with np.load('tips.npz') as ck:tips.load_state_dict({k:torch.from_numpy(ck[k]) for k in ck})
tips.eval().cuda()
sig=SiglipVisionModel.from_pretrained('sig',local_files_only=True).eval().cuda()
with torch.inference_mode():
    for j in range(48):
        f=Path(f'{j:03}.zip')
        while not f.exists():time.sleep(2)
        if f.with_suffix('.npz').exists():continue
        with zipfile.ZipFile(f) as z:
            ids=[int(k.split('/')[1]) for k in z.namelist() if k.startswith('448/')]
            def run(size):
                out=[]
                for i in range(0,len(ids),12):
                    a=np.stack([np.asarray(Image.open(io.BytesIO(z.read(f'{size}/{k}'))).convert('RGB')) for k in ids[i:i+12]])
                    x=torch.from_numpy(a).cuda().float().permute(0,3,1,2)/255
                    v=tips(x)[2] if size==448 else sig(x*2-1).last_hidden_state
                    out.append(torch.nn.functional.normalize(v.mean(1),dim=1).cpu().numpy())
                x=np.concatenate(out)
                assert x.shape==(len(ids),768) and np.allclose(np.linalg.norm(x,axis=1),1)
                return x
            np.savez('feature.tmp.npz',ids=ids,tips=run(448),sig=run(224))
            Path('feature.tmp.npz').replace(f.with_suffix('.npz'))
            print(j,time.ctime(),flush=True)
