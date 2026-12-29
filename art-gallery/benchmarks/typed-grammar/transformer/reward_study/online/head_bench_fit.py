"""Kalachakra classifier benchmark. No blind judgments or evaluation labels used for selection."""
import time,math,json
from pathlib import Path
import numpy as np,torch
from torch import nn
from torch.nn import functional as F
torch.set_num_threads(2)
torch.set_float32_matmul_precision('highest')
d=Path('head-bench')
def save(name,**kw):
 t=d/'writing.npz';np.savez(t,**kw);t.replace(d/(name+'.npz'))
def tensor(x):return torch.as_tensor(x,device='cuda',dtype=torch.float32)
def wait(name):
 path=d/(name+'.npz')
 while not path.exists():time.sleep(3)
 return np.load(path)
labs=[np.load(name) for name in ['ballot.npz','grammar_active/labels.npz','grammar_active2/labels.npz','grammar_active3/labels.npz']]
labels=np.concatenate([a['y'] for a in labs])
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
results=np.load('active3/results.npz')
te=results['target']
assert len(tr)==21725 and labels[tr].sum()==2513 and len(te)==5363 and not np.intersect1d(tr,te).size
fam=np.concatenate([labs[3]['oldfam']]+[z['fam'] for z in labs[1:]])[tr]
valid=np.isin(fam,np.random.default_rng(349).permutation(np.unique(fam))[:len(np.unique(fam))//6])
def block(i):
 a=[np.load(f'active{i}/features{j}.npz') for j in range(20)]
 np.testing.assert_array_equal(np.concatenate([b['ids'] for b in a]),labs[i]['ids'])
 return np.concatenate([b['x'] for b in a])
old=torch.cat(torch.load('spatial/global.pt',map_location='cpu',weights_only=True)[:5],1)/math.sqrt(5)
x=tensor(np.concatenate([old.numpy()]+[block(i) for i in range(1,4)]));del old
y=tensor(labels[tr])
base=np.load('active3/combo_moe10-0.npz')
center=tensor(base['center'])
xtr=(x[tr]-center).contiguous()
assert xtr.mean(0).abs().max()<1e-6
basis=tensor(base['basis'])
def augment(x,b=1.):return torch.cat([x,x.new_full((len(x),1),b)],1)
class Expert(nn.Module):
 def __init__(self,i,production=False):
    super().__init__()
    u=tensor(base['params'][i])
    self.w=nn.Parameter(u[:7681].clone())
    self.a=nn.Parameter(u[7681:].clone().view(2,17,4))
 def forward(self,h):
    z=augment(h@basis)*.15
    return augment(h,.1)@self.w+((z@self.a[0]).softmax(1)*(z@self.a[1])).sum(1)
class Projection(nn.Module):
 def __init__(self,name):
    super().__init__()
    self.name=name
    self.layer=nn.Linear(7680,32)
    self.out=nn.Linear(32,1)
    self.out.bias.data.fill_(-2.1)
    self.layer.bias.data.uniform_(-1.,1.)
    if name=='spline':self.knots=nn.Parameter(torch.randn(32,9)*.25)
 def forward(self,h):
    z=self.layer(h*45)
    if self.name=='tanh':v=z.tanh()
    elif self.name=='gaussian':v=(-.5*z.square()).exp()
    else:
        pos=(z+4).clamp(0,8)
        idx=pos.long().clamp_max(7)
        v=torch.lerp(self.knots.gather(1,idx.T).T,self.knots.gather(1,idx.T+1).T,pos-idx)
    return self.out(v)[:,0]
# Full-batch training. Select epoch on a family-held-out subset then refit all 21,725.
def train(name,h,seed,epochs=None):
 torch.manual_seed(800+seed)
 if name in ('spectral','control'):
    # Use identical initialization for the spectral and weight-regularized control fits.
    model=Expert(seed).cuda()
    with torch.no_grad():
        model.w.zero_();model.w[-1]=-21;model.a.normal_(0,.4);model.a[1].zero_()
    opt=torch.optim.Adam([dict(params=[model.w],lr=.075),dict(params=[model.a],lr=.08)])
 elif name in ['tips','siglip','dino']:
    model=nn.Sequential(nn.Linear(h.shape[1],1),nn.Flatten(0)).cuda()
    model[0].bias.data.fill_(-2.1)
    opt=torch.optim.Adam(model.parameters(),lr=.08)
 else:
    model=Projection(name).cuda()
    opt=torch.optim.AdamW([dict(params=model.layer.parameters(),lr=.00035),dict(params=model.out.parameters(),lr=.012)]+([dict(params=[model.knots],lr=.025)] if name=='spline' else []),weight_decay=.02)
 mask=torch.as_tensor(~valid,device='cuda') if epochs is None else slice(None)
 xx=h[mask];yy=y[mask];best=float('inf');step=0
 limit=2500 if name in ('tips','siglip','dino') else 500
 for it in range(1,(epochs or limit)+1):
    opt.zero_grad()
    logits=model(xx)
    loss=F.binary_cross_entropy_with_logits(logits,yy)
    if name in ('spectral','control'):
        loss=loss+(.001*logits.square().mean() if name=='spectral' else .025*model.w[:-1].square().sum()/len(yy))+(.005*model.a[0].square().sum()+.5*model.a[1].square().sum())/len(yy)
    elif name in ['tips','siglip','dino']:loss=loss+.025*model[0].weight.square().sum()/len(yy)
    loss.backward();opt.step()
    if epochs is None and (it<=10 or it%5==0):
        with torch.no_grad():val=F.binary_cross_entropy_with_logits(model(h[~mask]),y[~mask]).item()
        if val<best:best,step=val,it
        if it-step>=65:break
 if epochs is None:return step,best
 return model.eval()
while not (d/'blind.npz').exists():time.sleep(3)
epoch=wait('epoch');blind=wait('blind');legacy=wait('legacy')
test=torch.cat([x[te],tensor(epoch['x']),tensor(legacy['x']),tensor(blind['x'])])-center
del x
norm=tensor(np.concatenate([wait('dino')['x'][tr],wait('dino')['x'][te],epoch['di'],legacy['di'],blind['di']]))
norm=F.normalize(norm,dim=1);norm=(norm-norm[:len(tr)].mean(0))/math.sqrt(2)
def features(k):
 if k=='dino':return norm[:len(tr)],norm[len(tr):]
 if k in ('tips','siglip'):
    i=int(k=='siglip')
    return tuple(a.reshape(len(a),5,2,768)[:,:,i].flatten(1).contiguous() for a in (xtr,test))
 return xtr,test
with torch.no_grad():
 pred=torch.stack([Expert(i)(test) for i in range(3)]).mean(0).cpu().numpy()
 print('check',np.max(abs(pred[:len(te)]-results['New MoE'])),np.max(abs(1/(1+np.exp(-pred[-1500:]))-np.load('blind6000/results.npz')['q'])))
 np.testing.assert_allclose(pred[:len(te)],results['New MoE'],atol=.0003)
 np.testing.assert_allclose(1/(1+np.exp(-pred[-1500:])),np.load('blind6000/results.npz')['q'],atol=.001)
save('final-base',s=pred)
save('breadth',x=np.concatenate([epoch['di'],legacy['di'],blind['di']]))
for name in ['tanh','gaussian','spline','tips','siglip','dino','control','spectral']:
 if (d/f'final-{name}.npz').exists():continue
 h,t=features(name)
 step,val=train(name,h,0)
 print(time.ctime(),name,step,val)
 assert step>0
 scores=[]
 for seed in range(1 if name in ['tips','siglip','dino'] else 3):
    model=train(name,h,seed,step)
    torch.save(model.state_dict(),d/f'{name}-{seed}.pt')
    with torch.no_grad():scores.append(model(t).cpu().numpy())
 save('final-'+name,s=np.mean(scores,0),step=step,val=val)
print('complete')
