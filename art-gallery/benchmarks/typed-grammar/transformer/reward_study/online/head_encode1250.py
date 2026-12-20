"""Pack verified native ballot images at encoder input resolution, then encode offline."""
from pathlib import Path
import sys,io,hashlib,zipfile
from PIL import Image
import numpy as np
def pack():
    base=Path('online')
    root=Path('../../../../dist/graph-training/rloo')
    corrective='corrective' in sys.argv
    folder=base/('corrective1250' if corrective else 'headstudy1250')
    h=np.load(folder/'full_features.npz' if corrective else base/'fresh1500/prior.npz')
    i=0
    with zipfile.ZipFile(folder/'inputs.zip','w') as archive:
        for s in ['corrective1250'] if corrective else 'fresh00 blind250 blind500 blind750 adaptive750 keeper750 blind1000 keeper1000 blind1250 keeper1250'.split():
            z=np.load(base/s/'full_features.npz')
            assert np.array_equal(h['x'][i:i+len(z['x'])],z['x'])
            for k,digest in zip(z['keys'],z['hashes'],strict=True):
                p=root/('online-'+s)/'detail'/(k+'.webp')
                if not p.exists() and s=='fresh00':p=base/s/'full'/(k+'.webp')
                raw=p.read_bytes()
                assert hashlib.sha256(raw).hexdigest()==digest
                im=Image.open(io.BytesIO(raw)).convert('RGB')
                assert im.size==(900,900)
                for label,method in [('D',Image.Resampling.BICUBIC),('S',Image.Resampling.BILINEAR)]:
                    buf=io.BytesIO()
                    im.resize((224,224),method).save(buf,'WEBP',lossless=True,method=0)
                    archive.writestr(label+str(i),buf.getvalue())
                i+=1
    assert i==(160 if corrective else 1280)

def encode():
    import torch
    from probe_extract import net
    folder=Path(__file__).parent
    out={}
    with zipfile.ZipFile(folder/'inputs.zip') as z, torch.inference_mode():
        for name in ['DINOv2','SigLIP2']:
            model,size=net(name)
            assert size==224
            model.eval().cuda()
            chunks=[]
            count=len(z.namelist())//2
            assert count in (160,1280)
            for start in range(0,count,32):
                x=np.stack([np.asarray(Image.open(io.BytesIO(z.read(name[0]+str(i)))).convert('RGB')) for i in range(start,start+32)])
                x=torch.tensor(x,device='cuda',dtype=torch.float32)/255
                if name=='DINOv2':
                    x=(x-x.new_tensor([.485,.456,.406]))/x.new_tensor([.229,.224,.225])
                    h=model(x.permute(0,3,1,2)).last_hidden_state
                    features=[h[:,0],h[:,1:].mean(1)]
                else:
                    h=model((x*2-1).permute(0,3,1,2))
                    features=[h.pooler_output,h.last_hidden_state.mean(1)]
                chunks.append(torch.stack(features,1).cpu().numpy())
            out[name]=np.concatenate(chunks)
            print(name,out[name].shape,flush=True)
    np.savez(folder/'features.npz',**out)
if __name__=='__main__':
    if len(sys.argv)>1:pack()
    else:encode()
