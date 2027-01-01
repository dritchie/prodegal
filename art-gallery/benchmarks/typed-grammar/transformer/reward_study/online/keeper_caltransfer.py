"""Fit on the earlier 1,500 votes only. Run on Brown with one compact stdin dataset."""
import numpy as np,torch,json,sys,io,hashlib
from pathlib import Path
torch.set_num_threads(1)
root=Path('.')
Path('.backup-latest').touch()
blob=sys.stdin.buffer.read()
p=Path('dataset.npz')
if not p.exists():
    Path('dataset.tmp').write_bytes(blob)
    Path('dataset.tmp').replace(p)
assert p.read_bytes()==blob
config=dict(data=hashlib.sha256(blob).hexdigest(),source=Path(__file__).read_text())
cfg=Path('config.json')
if not cfg.exists():
    Path('config.tmp').write_text(json.dumps(config))
    Path('config.tmp').replace(cfg)
assert json.loads(cfg.read_text())==config
s,g,y=[torch.tensor(np.load(p)[k]) for k in ('s','g','y')]
assert len(s)==1500 and y.sum()==152
one=torch.ones_like(s)
labels=torch.nn.functional.one_hot(g,12).double()
design=torch.column_stack([one,s,labels,labels*s[:,None]])
latest=Path('latest.pt')
def load():return torch.load(latest,weights_only=False,map_location='cpu')
state=load() if latest.exists() else dict(done={},active='',step=0)
def save():
    torch.save(state,'tmp.pt')
    Path('tmp.pt').replace(latest)
for name,n in [('offset',1),('global',2),('group',14),('slopes',26)]:
    if name in state['done']:continue
    x=design[:,:n]
    reg=torch.tensor([.01,1.]+[4.]*12+[16.]*12,dtype=torch.double)[:n]
    if state['active']!=name:
        state.update(active=name,step=0,weights=torch.zeros(n,dtype=torch.double),optimizer=dict(method='full Newton',ridge=reg))
    def objective(w):
        z=s+x@w
        return (torch.nn.functional.softplus(z)-y*z).sum()+.5*(reg*w*w).sum()
    for step in range(state['step'],25):
        w=state['weights']
        prob=torch.sigmoid(s+x@w)
        grad=x.T@(prob-y)+reg*w
        if grad.norm()<1e-7:break
        H=x.T@((prob*(1-prob))[:,None]*x)+torch.diag(reg)
        d=torch.linalg.solve(H,grad)
        rate=1.
        while objective(w-rate*d)>objective(w)+1e-10:
            rate*=.5
            assert rate>1e-9
        state.update(weights=w-rate*d,step=step+1)
        save()
    w=load()['weights']
    error=(x.T@(torch.sigmoid(s+x@w)-y)+reg*w).norm().item()
    assert error<1e-6,error
    state['done'][name]={k:state[k] for k in ['weights','optimizer','step']}
    save()
    print(name,state['step'],error,file=sys.stderr)
np.savez(sys.stdout.buffer,**{name:a['weights'].numpy() for name,a in load()['done'].items()})
