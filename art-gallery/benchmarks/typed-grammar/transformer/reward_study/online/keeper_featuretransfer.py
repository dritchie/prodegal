"""Earlier blind votes only. Cross-fit threshold estimates, then refit all 1500."""
from pathlib import Path
import torch,numpy as np,json,hashlib,sys
from torch.nn import functional as F
torch.set_num_threads(2)
torch.cuda.set_per_process_memory_fraction(.12)
def T(x):return torch.as_tensor(x,device='cuda',dtype=torch.float64)
Path('.backup-latest').touch()
p=Path('dataset.npz')
if not p.exists():
    a=np.load('../keeper-caltransfer/dataset.npz')
    rows=[np.load(f'../balanced/blind-{j}-{k}.npz') for j in range(2) for k in range(0,1500,12)]
    x=np.concatenate([r['x'] for r in rows])
    di=np.concatenate([r['di'] for r in rows])
    w=np.load('../balanced/fits/linear-False-0.npy')
    center=np.load('../balanced/grammar_active3/combo_moe10-0.npz')['center']
    s=(x-center)@w[:-1]+.1*w[-1]
    np.testing.assert_allclose(s[:1500],a['s'],atol=.0003)
    fold=np.random.default_rng(793).permutation(1500)%5
    np.savez('tmp.npz',x=x,di=di,s=s,y=a['y'],fold=fold)
    Path('tmp.npz').replace(p)
config=dict(source=Path(__file__).read_text(),dataset=hashlib.sha256(p.read_bytes()).hexdigest())
cfg=Path('config.json')
if not cfg.exists():
    Path('config.tmp').write_text(json.dumps(config))
    Path('config.tmp').replace(cfg)
assert json.loads(cfg.read_text())==config
data=np.load(p)
x=T(data['x'])
di=F.normalize(T(data['di']),dim=1)
s=T(data['s'])
y=T(data['y'])
fold=data['fold']
assert len(y)==1500 and int(y.sum())==152
latest=Path('latest.pt')
def load():return torch.load(latest,map_location='cpu',weights_only=False)
state=load() if latest.exists() else dict(done={},active='',step=0)
def save():
    torch.save(state,'tmp.pt')
    Path('tmp.pt').replace(latest)
out=dict(s=data['s'])
for kind,matrix,reg in [('joint',x,1.),('weak',x,10.),('strong',x,.1),('tips',x.reshape(-1,5,2,768)[:,:,0].flatten(1)*2**.5,1.),('sig',x.reshape(-1,5,2,768)[:,:,1].flatten(1)*2**.5,1.),('dino',di,1.)]:
    result=np.zeros(3000)
    for j in range(6):
        name=kind+str(j)
        train=np.where(fold!=j)[0]
        test=np.where(fold==j)[0] if j<5 else np.arange(1500,3000)
        center=matrix[train].mean(0)
        features=matrix-center
        coef=torch.nn.Parameter(torch.zeros(features.shape[1]+1,device='cuda',dtype=torch.float64))
        def make():return torch.optim.LBFGS([coef],max_iter=12,history_size=8,tolerance_grad=1e-8,tolerance_change=1e-11,line_search_fn='strong_wolfe')
        opt=make()
        def pred(i):return s[i]+features[i]@coef[:-1]+coef[-1]
        def closure():
            opt.zero_grad()
            L=F.binary_cross_entropy_with_logits(pred(train),y[train],reduction='sum')+.5*reg*coef[:-1].square().sum()
            L.backward()
            return L
        if name not in state['done']:
            if state['active']==name:
                coef.data.copy_(state['weights'])
                opt.load_state_dict(state['optimizer'])
            else:state.update(active=name,step=0)
            for step in range(state['step'],30):
                opt.step(closure)
                closure()
                state.update(step=step+1,weights=coef.detach().cpu().clone(),optimizer=opt.state_dict())
                save()
                if coef.grad.norm().item()<.0002:break
            assert coef.grad.norm().item()<.001
            state['done'][name]=dict(step=state['step'],weights=state['weights'],center=center.cpu())
            save()
        ck=load()
        coef.data.copy_(ck['done'][name]['weights'])
        if name==ck['active']:make().load_state_dict(ck['optimizer'])
        closure()
        assert coef.grad.norm().item()<.001
        result[test]=pred(test).detach().cpu().numpy()
    out[kind]=result
    print(kind,'restored',file=sys.stderr)
np.savez(sys.stdout.buffer,**out)
