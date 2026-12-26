"""Extract all spatial tokens and normalized intermediate global descriptors."""
from pathlib import Path
import hashlib,time,io,zipfile
from PIL import Image
import numpy as np,torch
from torch.nn import functional as F
from transformers import SiglipVisionModel
import image_encoder
torch.set_num_threads(3)
assert hashlib.sha256(Path('image_encoder.py').read_bytes()).hexdigest()=='7e8194f1c93d002cdd96c60bdb3ac71443dc669eb172478a6178992c83828c53'
tips=image_encoder.vit_base(img_size=448,patch_size=14,ffn_layer='mlp',block_chunks=0,init_values=1.,interpolate_antialias=True,interpolate_offset=0.)
with np.load('tips.npz') as ck:tips.load_state_dict({k:torch.from_numpy(ck[k]) for k in ck})
tips.eval().cuda()
sig=SiglipVisionModel.from_pretrained('sig',local_files_only=True).eval().cuda()
dest=Path('patches')
dest.mkdir(exist_ok=True)
mid=[]
def tap(kind):
    def capture(module,args,value):
        v=value[:,tips.num_register_tokens+1:] if kind=='tips' else value[0] if isinstance(value,tuple) else value
        mid.append(F.normalize(F.layer_norm(v,(768,)).mean(1),dim=1))
    return capture
for layer in [3,7,9,10]:
    tips.blocks[layer].register_forward_hook(tap('tips'))
    sig.vision_model.encoder.layers[layer].register_forward_hook(tap('sig'))
if __name__=="__main__":
 with torch.inference_mode():
    for j in range(48):
        path=dest/f'{j:03}.pt'
        if path.exists():continue
        old=np.load(f'{j:03}.npz')
        ids=old['ids']
        result={'ids':torch.from_numpy(ids)}
        with zipfile.ZipFile(f'{j:03}.zip') as z:
            for name,size,side in [('tips',448,32),('sig',224,14)]:
                grid=[];desc=[];last=[]
                for i in range(0,len(ids),12):
                    a=np.stack([np.asarray(Image.open(io.BytesIO(z.read(f'{size}/{k}'))).convert('RGB')) for k in ids[i:i+12]])
                    x=torch.from_numpy(a).cuda().float().permute(0,3,1,2)/255
                    mid.clear()
                    v=tips(x)[2] if size==448 else sig(x*2-1).last_hidden_state
                    assert len(mid)==4 and v.shape[1]==side*side
                    grid.append(v.half().cpu())
                    desc.append(torch.stack(mid,1).cpu())
                    last.append(F.normalize(v.mean(1),dim=1).cpu())
                result[name]=torch.cat(grid)
                result[name+'mid']=torch.cat(desc)
                torch.testing.assert_close(torch.cat(last),torch.from_numpy(old[name]),atol=2e-5,rtol=1e-4)
        torch.save(result,dest/'tmp')
        (dest/'tmp').replace(path)
        print(j,time.ctime(),flush=True)
