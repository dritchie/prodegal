"""Frozen SigLIP MLP channel weight sweep. Run from balanced via keeper_stablecut.sh."""
import io,sys,zipfile,itertools,hashlib,math
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from torch.nn import functional as F
from transformers import SiglipVisionModel

torch.set_num_threads(2)
torch.cuda.set_per_process_memory_fraction(.19)
torch.set_grad_enabled(False)
model=SiglipVisionModel.from_pretrained('sig',local_files_only=True).eval().cuda().vision_model
layers=model.encoder.layers
assert len(layers)==12
w=torch.tensor(np.load('fits/linear-False-0.npy')[:-1].reshape(5,2,768)[:,1].copy(),device='cuda',dtype=torch.float32)/math.sqrt(10)
assert model.config.num_attention_heads==12
W=layers[-1].mlp.fc2.weight.float()
def score(x,last):
    return F.normalize(F.layer_norm(x.float(),(768,)).mean(1),dim=1)@w[4]+F.normalize(model.post_layernorm(last.float()).mean(1),dim=1)@w[0]
def sweep(images,ref):
    # Suppress activation channels before fc2, equivalent to zeroing weight columns.
    with torch.autocast('cuda',dtype=torch.float16):
        x=model.pre_layrnorm(model.embeddings(images)) if hasattr(model,'pre_layrnorm') else model.embeddings(images)
        for layer in layers[:10]:
            x=layer(x,None)[0]
        v=layers[10](x,None)[0]
        layer=layers[11]
        u=v+layer.self_attn(hidden_states=layer.layer_norm1(v),attention_mask=None)[0]
        mlp=layer.mlp
        act=mlp.activation_fn(mlp.fc1(layer.layer_norm2(u)))
        if ref is None:
            with torch.enable_grad(),torch.autocast('cuda',enabled=False):
                last=(u+mlp.fc2(act.float())).detach().float().requires_grad_()
                grad,=torch.autograd.grad(score(v,last).sum(),last)
                return ((grad@W)*act.float()).sum(1).detach().cpu().numpy()
        values={'original' :score(v,u+mlp.fc2(act))}
        for k,idx in orders.items():
            z=act.clone()
            for n in (4,16):
                z[:,:,idx[:n]]=act[:,:,idx[:n]]*.5
                z[:,:,idx[-n:]]=act[:,:,idx[-n:]]*1.5
                values[f'{k}_{n}']=score(v,u+mlp.fc2(z))
    result=torch.stack([values[k] for k in settings],1).float().cpu().numpy()
    assert np.isfinite(result).all()
    return result-result[:,:1],result[:,0]-ref

cache=Path('blocks-'+hashlib.sha256(Path(sys.argv[0]).read_bytes()).hexdigest()[:12])
cache.mkdir(exist_ok=True)
def shards():
    for j,name in enumerate(['grammar_bench','grammar_active','grammar_active2','grammar_active3']):
        f=Path(name)
        ids=np.load(f/('labels.npz' if j else 'split.npz'))['ids']
        for i in range(0,len(ids),256):
            p=f/f'{i//256:03}.npz'
            z=np.load(p)
            np.testing.assert_array_equal(z['ids'],ids[i:i+256])
            yield p.with_suffix('.zip'),['224/'+str(k) for k in z['ids']],z['x']
    for j,p in enumerate(['head-bench/old.zip','blind6000/images.zip']):
        for i in range(0,1500,120):
            end=min(1500,i+120)
            yield p,list(map(str,range(i,end))),np.concatenate([np.load(f'blind-{j}-{k}.npz')['x'] for k in range(i,end,12)])
o=np.load('../keeper-crossfit/results.npz')
train=o['train']
base=o['oof']
labels=np.concatenate([np.load(Path(f)/('labels.npz' if j else 'split.npz'))['y'] for j,f in enumerate(['grammar_bench','grammar_active','grammar_active2','grammar_active3'])])
pos=labels[train].astype(bool)
assert len(train)==18129 and pos.sum()==2091
sens=np.zeros((len(train),W.shape[1]),np.float32)
start=0
for n,(p,keys,features) in enumerate(shards()):
    if start>=len(labels):break
    ids=np.flatnonzero((train>=start)&(train<start+len(keys)))
    path=cache/f'sens{n}.npy'
    old=Path('blocks-0a8f3137ddcb')/path.name
    if old.exists():path=old
    if len(ids) and not path.exists():
        blocks=[]
        with zipfile.ZipFile(p) as z:
            for i in range(0,len(ids),32):
                imgs=[Image.open(io.BytesIO(z.read(keys[k-start]))).convert('RGB').resize((224,224),Image.Resampling.BILINEAR) for k in train[ids[i:i+32]]]
                u=torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255
                blocks.append(sweep(u*2-1,None))
        np.save(cache/'tmp.npy',np.concatenate(blocks))
        (cache/'tmp.npy').replace(path)
    if len(ids):sens[ids]=np.load(path)
    start+=len(keys)
    if n%20==0:print('sensitivity',n,file=sys.stderr,flush=True)
assert np.isfinite(sens).all() and (np.linalg.norm(sens,axis=1)>0).all()
def contrast(mask):
    return sens[pos&mask].mean(0)-sens[~pos&mask].mean(0)
near=contrast((base>=-1)&(base<0))
fold=o['fold']
vectors=[]
counts=[]
for j in range(5):
    weights=np.zeros(len(pos))
    for i in range(20):
        mask=(base>=-1+i/20)&(base< -1+(i+1)/20)&(fold==j)
        p=np.flatnonzero(mask&pos)
        r=np.flatnonzero(mask&~pos)
        if not len(r):continue
        weights[p]=1
        weights[r]=-len(p)/len(r)
    counts.append(sum(weights>0))
    vectors.append((weights/counts[-1])@sens)
V=np.array(vectors)
V/=np.linalg.norm(V,axis=1,keepdims=True)
stats=V@V.T
orders={}
mu=V.mean(0)
stable=(V.min(0)>0)|(V.max(0)<0)
assert min(sum(stable&(mu>0)),sum(stable&(mu<0)))>=16
for j,d in dict(stable=mu*stable,weak=np.sign(mu)*abs(V).min(0)*stable,unstable=mu*~stable).items():
    for k,sign in [('forward',1),('reverse',-1)]:
        orders[f'{k}_{j}']=torch.tensor(np.argsort(sign*d),device='cuda')
settings=['original']+[f'{k}_{n}' for k in orders for n in (4,16)]
rows=[]
for n,(p,keys,features) in enumerate(shards()):
    path=cache/f'{n}.npz'
    if not path.exists():
        ref=(features.reshape(-1,5,2,768)[:,[0,4],1]*w[[0,4]].cpu().numpy()).sum((1,2))*math.sqrt(10)
        batches=[]
        with zipfile.ZipFile(p) as z:
            for i in range(0,len(keys),32):
                imgs=[Image.open(io.BytesIO(z.read(k))).convert('RGB').resize((224,224),Image.Resampling.BILINEAR) for k in keys[i:i+32]]
                u=torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255
                batches.append(sweep(u*2-1,ref[i:i+32]))
        d,e=map(np.concatenate,zip(*batches))
        if n%10==0:print(n,float(abs(e).max()),file=sys.stderr,flush=True)
        assert abs(e).max()<.1
        np.savez(cache/'tmp.npz',d=d,e=e)
        (cache/'tmp.npz').replace(path)
    rows.append(dict(np.load(path)))
np.savez(sys.stdout.buffer,vectors=V,counts=counts,stats=stats,settings=settings,indices=torch.stack(list(orders.values())).cpu().numpy(),**{k:np.concatenate([r[k] for r in rows]) for k in ['d','e']})
