"""Cache frozen SigLIP2 patches and the input to the final MLP projection."""
from probe_extract import net
import torch,io,zipfile,numpy as np
from pathlib import Path
from PIL import Image
d=Path(__file__).parent
net,_=net('SigLIP2')
net.eval().cuda()
v=getattr(net,'vision_model',net)
print(type(v),list(v._modules),flush=True)
cache={}
def capture(name):
    def hook(m,args):cache[name]=args[0].detach()
    return hook
proj=v.encoder.layers[-1].mlp.fc2
proj.register_forward_pre_hook(capture('mlp'))
norm=v.post_layernorm
norm.register_forward_pre_hook(capture('pre'))
parts=[]
with torch.no_grad():
    for folder,n in [(Path('runs/headstudy1250'),1280),(Path('runs/compare1250'),160),(d,160)]:
        with zipfile.ZipFile(folder/'inputs.zip') as z:
            means=[]
            for i in range(0,n,32):
                a=np.stack([np.asarray(Image.open(io.BytesIO(z.read('S'+str(j)))).convert('RGB')) for j in range(i,i+32)])
                x=torch.tensor(a,device='cuda',dtype=torch.float32)/255
                y=net((x*2-1).permute(0,3,1,2)).last_hidden_state
                assert torch.allclose(y,norm(cache['pre']))
                means.append(y.mean(1).cpu().numpy())
                parts.append([cache[k].half().cpu() for k in ('pre','mlp')])
        if folder!=d:
            ref=np.load(folder/'features.npz')['SigLIP2'][:,1]
            assert np.allclose(np.vstack(means),ref,atol=.0001)
        print(folder,len(parts),cache['mlp'].shape,flush=True)
torch.save(dict(pre=torch.cat([x[0] for x in parts]),mlp=torch.cat([x[1] for x in parts]),weight=norm.weight.detach().cpu(),bias=norm.bias.detach().cpu(),eps=norm.eps),d/'cache.pt')
