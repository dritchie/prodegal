"""Offline replay from keeper12088. Copy alongside operation_groups.py, run with portable/env.sh."""
import sys, json, gzip, hashlib
sys.path.insert(0,"packages")
from pathlib import Path
import numpy as np
from PIL import Image
import torch
import torch.nn.functional as F
from grammar_variance_trace import load9, root
from grammar_dino import DinoDPP
from operation_groups import family
from dpp_reward import credit

torch.set_num_threads(2)
cfg=json.loads(Path('continuous9/config.json').read_text())
vocab=json.loads((root/'schema.json').read_text())['vocab']
names=sorted({family(k[3:]) for k in vocab if k.startswith('op/')})
spatial='--spatial' in sys.argv
cache=Path('kernel-spatial-v1' if spatial else 'kernel-replay-v1')
cache.mkdir(exist_ok=True)
steps=[0,250,2500,4500,5000,5250,5500,5750]+([6000] if spatial else [])

def folder(n,j):
    base=Path('continuous9')/str(n) if n>250 else Path('pilot250')
    return base/('reuse' if n else 'initial')/f'eval{j}'

def unit(x):
    return x/np.maximum(1e-12,np.linalg.norm(x,axis=1,keepdims=True))

spatial_keys=['early','grid2','grid4','local','relations','mid','midgrid','midlocal','midrelations']

def describe(h):
    patches=h[:,1:].reshape(len(h),16,16,-1).permute(0,3,1,2)
    def pooled(size):
        return F.avg_pool2d(patches,16//size).flatten(1)
    z=F.normalize(patches-patches.mean((2,3),keepdim=True),dim=1)
    local=[]
    for d in (1,2,4):
        for dy,dx in [(0,d),(d,0),(d,d),(d,-d)]:
            corr=(z*z.roll((-dy,-dx),(2,3))).sum(1)
            valid=corr[:,:16-dy,max(0,-dx):16-max(0,dx)]
            local.append(F.adaptive_avg_pool2d(valid,4).flatten(1))
    small=F.normalize(F.avg_pool2d(z,2).flatten(2),dim=1)
    gram=small.transpose(1,2)@small
    a,b=torch.triu_indices(64,64,1,device=h.device)
    return pooled(1),pooled(2),pooled(4),torch.cat(local,1),gram[:,a,b]

@torch.inference_mode()
def extract(p):
    a=np.load(p/'features.npz')
    ix=a['ix']
    if spatial:
        result=[]
        for chunk in range(0,len(ix),12):
            imgs=np.stack([np.asarray(Image.open(p/f'{i}.webp').convert('RGB').resize((224,224),Image.Resampling.BICUBIC)) for i in ix[chunk:chunk+12]])
            x=torch.tensor(imgs,device='cuda').float()/255
            x=(x-x.new_tensor([.485,.456,.406]))/x.new_tensor([.229,.224,.225])
            h=dino.model(x.permute(0,3,1,2),output_hidden_states=True).hidden_states
            early=describe(h[4])
            mid=describe(h[8])
            result.append([z.cpu().numpy() for z in (*early,mid[0],*mid[2:])])
        return dict(zip(spatial_keys,map(np.concatenate,zip(*result))))
    traces,_,_=torch.load(p/'rollout.pt',map_location='cpu',weights_only=False)
    rows=json.load(gzip.open(p/'rows.gz'))
    hist=np.zeros((len(ix),len(names)))
    graph=[]
    for i,k in enumerate(ix):
        for op in rows[k]['ops']:hist[i,names.index(family(op))]+=1
        assert [vocab[t][3:] for t,*_ in traces[k] if vocab[t].startswith('op/')]==rows[k]['ops']
    for start in range(0,len(ix),8):
        batch=[traces[i] for i in ix[start:start+8]]
        t=np.zeros((len(batch),max(map(len,batch))+1),np.int64)
        t[:,0]=1
        u=np.zeros_like(t,dtype=np.float32)
        for i,b in enumerate(batch):
            for j,(token,x,_) in enumerate(b,1):t[i,j]=token;u[i,j]=x
        with torch.autocast('cuda',dtype=torch.bfloat16):
            h=net.hidden(torch.tensor(t,device='cuda'),torch.tensor(u,device='cuda')).float()
        for i,b in enumerate(batch):
            pos=[j for j in range(1,len(b)+1) if vocab[t[i,j]].startswith('op/')]
            graph.append(h[i,pos].mean(0).cpu().numpy())
    outputs=[]
    for start in range(0,len(ix),12):
        imgs=np.stack([np.asarray(Image.open(p/f'{k}.webp').convert('RGB').resize((224,224),Image.Resampling.BICUBIC)) for k in ix[start:start+12]])
        x=torch.tensor(imgs,device='cuda').float()/255
        gray=x@x.new_tensor([.299,.587,.114])
        def encode(z):
            z=(z-z.new_tensor([.485,.456,.406]))/z.new_tensor([.229,.224,.225])
            return dino.model(z.permute(0,3,1,2),output_hidden_states=True).hidden_states
        rgb=encode(x)
        early=rgb[4][:,1:].mean(1)
        mono=encode(gray[...,None])[-1][:,1:].mean(1)
        shape=[]
        for size in (112,56,28):
            y=F.adaptive_avg_pool2d(gray[:,None],size)[:,0]
            dy,dx=torch.gradient(y,dim=(1,2))
            theta=torch.atan2(dy,dx)
            bins=torch.arange(8,device='cuda')*np.pi/8
            weights=(torch.cos(theta[:,None]-bins[None,:,None,None])**16)*torch.hypot(dx,dy)[:,None]
            shape.append(F.normalize(F.adaptive_avg_pool2d(weights,4).flatten(1),dim=1))
        outputs.append([v.cpu().numpy() for v in (early,mono,torch.cat(shape,1))])
    return dict(zip(['early','gray','shape'],map(np.concatenate,zip(*outputs))),graph=np.stack(graph),counts=np.sqrt(hist))

if '--extract' in sys.argv:
    if not spatial:net=load9()
    dino=DinoDPP('.')
    for n in steps:
        for j in range(4):
            file=cache/f'{n}-{j}.npz'
            if not file.exists():
                tmp=file.with_suffix('.tmp.npz')
                np.savez(tmp,**extract(folder(n,j)))
                tmp.replace(file)
        print(n,flush=True)
    sys.exit()

keys=spatial_keys if spatial else ['early','gray','shape','graph','counts']
def clean(k,x):
    return np.c_[x,np.linalg.norm(x,axis=1)==0] if k=="shape" else x
centers={k:unit(clean(k,np.concatenate([np.load(cache/f'0-{j}.npz')[k].astype(float) for j in range(4)]))).mean(0) for k in keys}
centers['live']=np.load(next(Path('dino').glob('*/training-center.npy')))
assert hashlib.sha256(centers['live'].tobytes()).hexdigest()==cfg['center']
centers['rgb']=unit(np.concatenate([np.load(folder(0,j)/'features.npz')['x'].astype(float) for j in range(4)])).mean(0)
for n in steps:
    for j in range(4):
        p=folder(n,j)
        rows=json.load(gzip.open(p/'rows.gz'))
        a=np.load(p/'features.npz')
        f=np.load(cache/f'{n}-{j}.npz')
        q=a['q']
        ix=a['ix']
        result=dict(step=n,batch=j,ix=ix.tolist(),score=q.tolist(),nodes=a['nodes'].tolist(),kernels={})
        for k,center in centers.items():
            x=a['x'] if k in ('live','rgb') else clean(k,f[k])
            r,v,*_=credit(q,x,a['nodes'],cfg['scale'],center=center)
            if k=='live':np.testing.assert_allclose(r,[rows[i]['reward'] for i in ix],atol=1e-5)
            z=unit(unit(x.astype(float))-center)
            sim=z@z.T
            np.fill_diagonal(sim,-2)
            result['kernels'][k]=[v.tolist(),sim.argmax(1).tolist(),r.tolist()]
        print(json.dumps(result),flush=True)
