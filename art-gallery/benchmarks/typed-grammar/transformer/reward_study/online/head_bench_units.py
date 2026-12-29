"""Measure redundancy of the learned hidden units on the 3,000 blind images."""
from pathlib import Path
import torch,numpy as np
torch.set_num_threads(3)
d=Path('head-bench')
x=torch.from_numpy(np.concatenate([np.load(d/f'{k}.npz')['x'] for k in ('legacy','blind')])-np.load('active3/combo_moe10-0.npz')['center']).float()
for name in ['tanh','gaussian','spline']:
 vals=[]
 for i in range(3):
    p=torch.load(d/f'{name}-{i}.pt',map_location='cpu',weights_only=True)
    z=(x*45)@p['layer.weight'].T+p['layer.bias']
    if name=='tanh':v=z.tanh()
    elif name=='gaussian':v=(-.5*z.square()).exp()
    else:
        pos=(z+4).clamp(0,8);idx=pos.long().clamp_max(7)
        v=torch.lerp(p['knots'].gather(1,idx.T).T,p['knots'].gather(1,idx.T+1).T,pos-idx)
    np.testing.assert_allclose((v@p['out.weight'].T+p['out.bias']).flatten().numpy(),(v*p['out.weight']).sum(1).numpy()+p['out.bias'].item(),atol=.0001)
    h=(v-v.mean(0))*p['out.weight']
    s=torch.linalg.svdvals(h).square();s/=s.sum()
    vals.append([float(s[0]),float(s[:3].sum()),float((-(s*s.log()).sum()).exp())])
 print(name,np.mean(vals,axis=0))
