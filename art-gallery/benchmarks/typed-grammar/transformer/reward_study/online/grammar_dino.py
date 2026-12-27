"""Pinned DINOv2 patch-mean diversity for the mixture policy. No fallback."""
import hashlib,io,json,zipfile
from pathlib import Path
from PIL import Image
from transformers import Dinov2Model
import numpy as np,torch
from dpp_reward import credit
REV='f9e44c814b77203eaa57a6bdbbd535f21ede1415'
class DinoDPP:
    def __init__(self,root):
        folder=Path(root)/'dino'/REV
        for file,sha in [('model.safetensors','d73036b56966966d07975d696bde331762f37297e2f095de8cea0040c3aa0841'),('config.json','f7ff4cfa73d2f70647dbf6950541ad25d73082d54c2e7e9bded160c7656b2a70')]:
            if hashlib.sha256((folder/file).read_bytes()).hexdigest()!=sha:raise ValueError('Wrong DINOv2 weights or config')
        self.model=Dinov2Model.from_pretrained(folder,local_files_only=True).cuda().eval()
        path=folder/'training-center.npy'
        if not path.exists():
            data=np.load(Path(root)/'ballot.npz')
            parts=[]
            for j in range(6):
                ix=np.arange(256*j,256*(j+1))
                with zipfile.ZipFile(Path(root)/f'{j:03}.zip') as z:
                    imgs=[Image.open(io.BytesIO(z.read(f'448/{k}'))).convert('RGB') for k in data['ids'][ix[data['fold'][ix]!=0]]]
                    parts.append(self.encode(imgs))
            c=np.concatenate(parts).astype(float)
            c/=np.linalg.norm(c,axis=1,keepdims=True)
            np.save(folder/'tmp.npy',c.mean(0))
            (folder/'tmp.npy').replace(path)
        self.center=np.load(path)
    @torch.inference_mode()
    def encode(self,images):
        features=[]
        for i in range(0,len(images),32):
            a=np.stack([np.asarray(im.resize((224,224),Image.Resampling.BICUBIC)) for im in images[i:i+32]])
            x=torch.from_numpy(a).cuda().float()/255
            x=(x-x.new_tensor([.485,.456,.406]))/x.new_tensor([.229,.224,.225])
            h=self.model(x.permute(0,3,1,2)).last_hidden_state
            assert h.shape[1:]==(257,768)
            features.append(h[:,1:].mean(1).cpu().numpy())
        return np.concatenate(features)
    def reward(self,images,q,nodes,scale):
        return credit(q,self.encode(images),nodes,scale=scale,center=self.center)
if __name__=='__main__':
    torch.set_num_threads(3)
    net=DinoDPP('.')
    src=Path('../epoch9-loaded')
    imgs=[Image.open(src/r['image']).convert('RGB') for r in json.loads((src/'draws.json').read_bytes())]
    x=net.encode(imgs)
    assert x.shape==(256,768) and np.isfinite(x).all()
    np.savez('variance/dinov2.npz',x=x,center=net.center,revision=REV)
    print('ready',x.shape)
