"""Score the same saved images with frozen vision encoders. No gallery index changes."""
import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image
import torch
from transformers import Dinov2Model, SiglipVisionModel


@torch.inference_mode()
def extract(paths, model_id, cls, crop):
    revision={'facebook/dinov2-base':'f9e44c814b77203eaa57a6bdbbd535f21ede1415',
              'google/siglip2-base-patch16-224':'75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2'}[model_id]
    base=Path('models/neighbor-pinned')/revision
    cfg=json.loads((base/'preprocessor_config.json').read_text())
    net=cls.from_pretrained(base,local_files_only=True).eval().cuda()
    print(model_id,revision,cfg,flush=True)
    mean=np.array(cfg['image_mean'],dtype=np.float32)
    sd=np.array(cfg['image_std'],dtype=np.float32)
    features=[]
    for i in range(0,len(paths),64):
        images=[]
        for path in paths[i:i+64]:
            with Image.open(path) as im:
                im=im.convert('RGB')
                if crop:
                    im=im.resize((256,256),Image.Resampling.BICUBIC).crop((16,16,240,240))
                else:
                    im=im.resize((224,224),Image.Resampling(cfg["resample"]))
                images.append((np.asarray(im,dtype=np.float32)/255-mean)/sd)
        x=torch.from_numpy(np.stack(images)).permute(0,3,1,2).cuda()
        features.append(torch.nn.functional.normalize(net(pixel_values=x).pooler_output.float(),dim=1))
    f=torch.cat(features)
    sim=f@f.T
    sim.fill_diagonal_(-torch.inf)
    assert torch.isfinite(f).all()
    return dict(revision=revision,neighbors=sim.topk(5).indices.tolist())


if __name__=='__main__':
    paths=sorted(Path(sys.argv[1]).glob('*.webp'))
    out=Path(sys.argv[2])
    result=dict(ids=[p.stem for p in paths])
    for name,model,cls in [('dino','facebook/dinov2-base',Dinov2Model),
                           ('siglip','google/siglip2-base-patch16-224',SiglipVisionModel)]:
        result[name]=extract(paths,model,cls,False)
        if name=="dino":
            result["crop"]=extract(paths,model,cls,True)
        out.write_text(json.dumps(result))
