"""Check restored weights against archived predictions, from balanced/ on the GPU."""
from pathlib import Path
import numpy as np,torch,math,zipfile,io
from torch.nn import functional as F
from PIL import Image
torch.set_num_threads(2)
torch.cuda.set_per_process_memory_fraction(.22)
torch.set_grad_enabled(False)
from grammar_patches import mid,sig,tips
def T(x):return torch.as_tensor(x,device='cuda',dtype=torch.float32)
def read(p):return torch.load(p/'latest.pt',map_location='cuda',weights_only=False)
deep=Path('../keeper-five')
light=Path('../keeper-five-light')
a=read(deep)
b=read(light)
data=np.load(deep/'dataset.npz')
ids=np.r_[data['val'],data['test'],np.arange(27088,30088)]
ix=np.array([0,1,3596,3597,9000,10700])
rows=ids[ix]
w=T(data['w'][:-1]).reshape(5,2,768)
paths=data['paths']
def inputs(size):
    imgs=[]
    for i in rows:
        p,key=paths[i]
        with zipfile.ZipFile(p) as z:
            img=Image.open(io.BytesIO(z.read(f'{size}/{key}' if i<27088 else key))).convert('RGB')
            imgs.append(np.asarray(img.resize((size,size),Image.Resampling.BILINEAR)))
    return T(np.stack(imgs)).permute(0,3,1,2)/255
u,v=inputs(448),inputs(224)
def encode():
    parts=[]
    for j in range(2):
        mid.clear()
        x=sig(v*2-1).last_hidden_state if j else tips(u)[2]
        parts.append(torch.stack([F.normalize(x.mean(1),dim=1),*mid],1))
    return torch.stack(parts,2)/math.sqrt(10)
base=encode()
def check(name,p,d):
    path=p/(name+'.npz')
    target=np.load(path)['d'][ix]
    err=np.max(abs(d.cpu().numpy()-target))
    print(name,'max error',err)
    assert err<.001
layers=sig.vision_model.encoder.layers
for name in ['attention','joint']:
    if name=='attention':
        mods=[m for j in [5,8] for m in [layers[j].self_attn.q_proj,layers[j].self_attn.k_proj]]
    else:
        mods=[m for j in [9,11] for m in [layers[j].self_attn.out_proj,layers[j].mlp.fc2,tips.blocks[j].attn.proj,tips.blocks[j].mlp.fc2]]
    orig=[m.weight.clone() for m in mods]
    net=a['done'][name]['weights']
    for j,m in enumerate(mods):m.weight.add_(net[str(2*j+1)]@net[str(2*j)])
    check(name,deep,((encode()-base)*w).sum((1,2,3)))
    for m,W in zip(mods,orig):m.weight.copy_(W)
gain=torch.einsum('ae,aed->ed',b['weights'][0],b['basis']).clamp(-1,1).exp()
for m,g in zip([tips.norm,sig.vision_model.post_layernorm],gain):
    m.weight.mul_(g)
    m.bias.mul_(g)
check('evolution',light,((encode()-base)*w).sum((1,2,3))+b['bias'][0])
X=base.flatten(1)-T(data['center'])
q=b['done']['concept']['weights']
feat=(X@q['axes'].T)/q['norm']
pred=F.linear(torch.tanh(F.linear(feat,q['0.weight'],q['0.bias'])),q['2.weight'],q['2.bias'])
check('concept',light,pred.flatten())
q=b['done']['experts']['weights']
gate=F.linear(F.normalize(X,dim=1)@q['centers'].T,q['gate.weight'],q['gate.bias']).softmax(1)
check('experts',light,(gate*F.linear(X,q['expert.weight'],q['expert.bias'])).sum(1))
