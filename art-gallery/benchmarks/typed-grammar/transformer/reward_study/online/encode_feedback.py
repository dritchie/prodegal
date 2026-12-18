"""Endymion: extract the same TIPS representation used for rollout rewards."""
from pathlib import Path
import hashlib,json
import numpy as np,torch
from PIL import Image
from probe_extract import net
root=Path(__file__).parent
model,size=net('TIPS')
assert size==448
model.eval().cuda()
with torch.inference_mode():
    for study,run in json.loads((root/'runs.json').read_text()).items():
        images=[]
        hashes=[]
        for group in json.loads((root/f'{study}.json').read_text()):
            for name in group['files']:
                im=Image.open(Path('runs')/run/(name+'.webp')).convert('RGB')
                hashes.append(hashlib.sha256(im.tobytes()).hexdigest()[:20])
                images.append(np.asarray(im.resize((448,448),Image.Resampling.BILINEAR)))
        vectors=[]
        for i in range(0,len(images),12):
            x=torch.from_numpy(np.stack(images[i:i+12])).cuda().float()/255.
            vectors.append(torch.nn.functional.normalize(model(x.permute(0,3,1,2))[2].mean(1),dim=1).cpu().numpy())
        np.savez(root/f'{study}.npz',x=np.vstack(vectors),hashes=hashes)
