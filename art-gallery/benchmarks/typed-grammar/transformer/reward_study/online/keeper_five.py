"""Shared frozen split, feature cache and rolling state for five interventions."""
import numpy as np,torch,math,io,zipfile,hashlib,json
from pathlib import Path
from PIL import Image
from torch import nn
from torch.nn import functional as F
from functools import lru_cache
run=Path('../keeper-five')
(run/'.backup-latest').touch()
torch.set_num_threads(2)
torch.cuda.set_per_process_memory_fraction(.32)
torch.manual_seed(478)
def T(x):return torch.as_tensor(x,dtype=torch.float32,device='cuda')
def dump(p,**kw):
    with p.with_suffix('.part').open('wb') as f:np.savez(f,**kw)
    p.with_suffix('.part').replace(p)
files=[]
rows=[]
labs=[]
for j,f in enumerate(map(Path,['grammar_bench','grammar_active','grammar_active2','grammar_active3'])):
    l=np.load(f/('labels.npz' if j else 'split.npz'))
    labs.append(l)
    for i in range(0,len(l['ids']),256):
        p=f/f'{i//256:03}.npz'
        z=np.load(p)
        np.testing.assert_array_equal(z['ids'],l['ids'][i:i+256])
        rows.append(z['x'])
        files.extend((p.with_suffix('.zip'),str(k)) for k in z['ids'])
for j,p in enumerate(['head-bench/old.zip','blind6000/images.zip']):
    files.extend((p,str(k)) for k in range(1500))
    for i in range(0,1500,12):rows.append(np.load(f'blind-{j}-{i}.npz')['x'])
x=np.concatenate(rows)
del rows
w=np.load('fits/linear-False-0.npy').astype('f')
center=np.load('grammar_active3/combo_moe10-0.npz')['center']
s=(x-center)@w[:-1]+.1*w[-1]
y=np.concatenate([l['y'] for l in labs]).astype(bool)
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
val=np.load('fits/linear-False.npz')['valid']
train=np.setdiff1d(tr,val)
test=np.load('grammar_active3/results.npz')['target']
ev=np.r_[val,test,np.arange(27088,30088)]
assert len(train)==18129 and len(np.unique(np.r_[train,ev]))==30088
np.testing.assert_allclose(s[test],np.load('fits/linear-False.npz')['s'],atol=.0003)
cfg=run/'config.json'
config=dict(seed=478,base='keeper12088/balanced',features=hashlib.sha256(x.tobytes()).hexdigest(),source=Path(__file__).read_text())
if not cfg.exists():
    cfg.with_suffix('.tmp').write_text(json.dumps(config))
    cfg.with_suffix('.tmp').replace(cfg)
assert json.loads(cfg.read_text())['features']==config['features']
if not (run/'dataset.npz').exists():
    dump(run/'dataset.npz',train=train,val=val,test=test,y=y,s=s,w=w,center=center,paths=np.array([[str(p),k] for p,k in files]))
latest=run/'latest.pt'
def load():return torch.load(latest,map_location='cpu',weights_only=False)
state=load() if latest.exists() else dict(done={},active='',step=0)
def save():
    tmp=run/'latest.tmp'
    torch.save(state,tmp)
    tmp.replace(latest)
    ck=load()
    assert ck['step']==state['step'] and ck['active']==state['active']
def begin(name,net,opt):
    if state['active']==name:
        net.load_state_dict(state['weights'])
        opt.load_state_dict(state['optimizer'])
        torch.set_rng_state(state['rng'])
        torch.cuda.set_rng_state(state['cuda_rng'])
    else:state.update(active=name,step=0)
    return state['step']
def snap(net,opt,i):
    state.update(step=i,weights=net.state_dict(),optimizer=opt.state_dict(),rng=torch.get_rng_state(),cuda_rng=torch.cuda.get_rng_state())
    save()
def finish(name):
    state['done'][name]={k:state[k] for k in ['weights','optimizer','step']}
    save()
def loss(z,t):
    pos=t.bool()
    return -torch.sigmoid(z[pos]/.45).mean()+6*torch.sigmoid(z[~pos]/.35).mean()+.2*F.binary_cross_entropy_with_logits(z,t)
@lru_cache(160)
def archive(p):return zipfile.ZipFile(p)
def image(i,size):
    p,k=files[i]
    im=Image.open(io.BytesIO(archive(p).read(f'{size}/{k}' if i<27088 else k))).convert('RGB')
    return np.asarray(im.resize((size,size),Image.Resampling.BILINEAR))
def pixels(ii,size):return T(np.stack([image(i,size) for i in ii])).permute(0,3,1,2)/255
def deep():
    from grammar_patches import sig,tips,mid
    sig.requires_grad_(False)
    tips.requires_grad_(False)
    W=T(w[:-1].reshape(5,2,768))/math.sqrt(10)
    def score(ii,kind):
        mid.clear()
        if kind:v=sig(pixels(ii,224)*2-1).last_hidden_state
        else:v=tips(pixels(ii,448))[2]
        assert len(mid)==4
        feat=torch.stack([F.normalize(v.float().mean(1),dim=1),*mid],1)
        ref=T(x[ii].reshape(-1,5,2,768)[:,:,kind])*math.sqrt(10)
        return ((feat-ref)*W[:,kind]).sum((1,2))
    layers=sig.vision_model.encoder.layers
    for name in ['attention','joint']:
        if name in state['done']:continue
        if name=='attention':
            mods=[m for j in [5,8] for m in [layers[j].self_attn.q_proj,layers[j].self_attn.k_proj]]
            kinds=[1]
        else:
            mods=[m for j in [9,11] for m in [layers[j].self_attn.out_proj,layers[j].mlp.fc2,tips.blocks[j].attn.proj,tips.blocks[j].mlp.fc2]]
            kinds=[1,0]
        torch.manual_seed(478)
        net=nn.ParameterList()
        hooks=[]
        for layer in mods:
            a=nn.Parameter(torch.randn(4,layer.in_features,device='cuda')/math.sqrt(layer.in_features))
            b=nn.Parameter(torch.zeros(layer.out_features,4,device='cuda'))
            net.extend([a,b])
            hooks.append(layer.register_forward_hook(lambda m,args,v,a=a,b=b:v+F.linear(F.linear(args[0],a),b)))
        opt=torch.optim.AdamW(net.parameters(),lr=.001 if name=='joint' else .003)
        for step in range(begin(name,net,opt),160):
            rng=np.random.default_rng(step+478)
            ii=np.r_[rng.choice(train[y[train]],4),rng.choice(train[~y[train]],8)]
            opt.zero_grad()
            with torch.autocast('cuda',dtype=torch.bfloat16):
                d=sum(score(ii,j) for j in kinds)
                L=loss(T(s[ii])+d,T(y[ii]))+.08*d.square().mean()
            L.backward()
            nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
            opt.step()
            if (step+1)%20==0:
                print(name,step+1,float(L),float(d.std()),flush=True)
                snap(net,opt,step+1)
        net.load_state_dict(load()['weights'])
        opt.load_state_dict(load()['optimizer'])
        with torch.no_grad():
            ii=ev[:4]
            ref=sum(score(ii,j) for j in kinds)
            orig=[m.weight.clone() for m in mods]
            for h in hooks:h.remove()
            for j,m in enumerate(mods):m.weight.add_(net[2*j+1]@net[2*j])
            torch.testing.assert_close(sum(score(ii,j) for j in kinds),ref,atol=.005,rtol=.005)
            paths=run/(name+'-eval')
            paths.mkdir(exist_ok=True)
            scores=[]
            for i in range(0,len(ev),144):
                file=paths/f'{i}.npz'
                if not file.exists():
                    parts=[]
                    for start in range(i,min(i+144,len(ev)),12):
                        ii=ev[start:start+12]
                        parts.append(sum(score(ii,j) for j in kinds).cpu().numpy())
                    dump(file,d=np.concatenate(parts))
                scores.append(np.load(file)['d'])
                if i%1440==0:print(name,'eval',i,flush=True)
            d=np.concatenate(scores)
            assert len(d)==len(ev) and np.isfinite(d).all()
            dump(run/(name+'.npz'),d=d)
            for m,v in zip(mods,orig):m.weight.copy_(v)
            finish(name)
if __name__=='__main__':deep()
