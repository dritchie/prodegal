"""Offline positive-only spherical KDE and distance baselines in the frozen encoder spaces."""
from pathlib import Path
source=Path('head_bench_fit.py').read_text()
exec(source[:source.index('with torch.no_grad():\n pred=torch.stack')])
import numpy as np
out={}
for k in ('joint','tips','siglip','dino'):
 h,t=features(k)
 # Undo training centering so no training negatives influence positive-only representations.
 if k=='dino':
    a=wait('dino')['x']
    h=tensor(a[tr]);t=tensor(np.concatenate([a[te],epoch['di'],legacy['di'],blind['di']]))
 else:
    mu=center if k=='joint' else center.reshape(5,2,768)[:,int(k=='siglip')].flatten()
    h=h+mu;t=t+mu
 h=F.normalize(h,dim=1);t=F.normalize(t,dim=1)
 pos=h[y==1]
 assert len(pos)==2513
 for chunk in t.split(512):
    sim=chunk@pos.T
    def add(key,value):out.setdefault(k+'_'+key,[]).append(value.cpu().numpy())
    top=sim.topk(10).values
    add('nn',top[:,0]);add('nn10',top[:,9])
    bg=chunk@h.T
    for scale in (10,50,200):
        logp=torch.logsumexp(scale*sim,1)-math.log(len(pos))
        add('kde'+str(scale),logp)
        add('ratio'+str(scale),logp-torch.logsumexp(scale*bg,1)+math.log(len(h)))
 print(k,'complete')
save('density',**{k:np.concatenate(v) for k,v in out.items()})
