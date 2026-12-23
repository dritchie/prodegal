"""On Endymion, extract DINOv2 features from the original evaluation renders."""
from probe_extract import net
from PIL import Image
from pathlib import Path
import torch,numpy as np,hashlib
net,_=net('DINOv2')
net.eval().cuda()
files=[]
for s in range(1000,2501,250):
    d=Path(f'runs/keeper-e10.v3-{s}')
    for i in range(s,s+3):
        files.extend(d/f'{i}-{j}.webp' for j in np.load(d/f'features-{i}.npz')['valid'])
    if s in (1000,2500):
        for j in range(3):
            files.extend(d/f'{s}-{j}-{k}.webp' for k in np.load(d/f'{s}-{j}.npz')['valid'])
features=[];hashes=[]
with torch.inference_mode():
    for j in range(0,len(files),32):
        imgs=[Image.open(f).convert('RGB') for f in files[j:j+32]]
        hashes.extend(hashlib.sha256(im.tobytes()).hexdigest()[:20] for im in imgs)
        x=torch.from_numpy(np.stack([np.asarray(im.resize((224,224),Image.Resampling.BICUBIC)) for im in imgs])).cuda().float()/255
        x=(x-x.new_tensor([.485,.456,.406]))/x.new_tensor([.229,.224,.225])
        h=net(x.permute(0,3,1,2)).last_hidden_state
        features.append(torch.stack([h[:,0],h[:,1:].mean(1)],1).cpu().numpy())
np.savez(Path(__file__).with_name('dino.npz'),keys=[str(f) for f in files],x=np.concatenate(features),hashes=hashes)
