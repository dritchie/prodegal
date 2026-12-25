from pathlib import Path
import hashlib, json, math, os, sys, time, random
import numpy as np
import torch
import torch.nn.functional as F
from model import Model,CONFIG

data=Path(os.environ.get('ART_TOKENS','data/tokens-v1'))
out=Path(sys.argv[1])
extend='--extend' in sys.argv
resume='--resume' in sys.argv
epoch=int(sys.argv[2]) if extend else 1
if resume and (out/'config.json').is_file():
    epoch=json.loads((out/'config.json').read_text()).get('epoch',1)
if extend:assert 2<=epoch and not resume
if 'ART_TOKENS' in os.environ and not resume and not (out/'latest.pt').exists():
    out.mkdir(exist_ok=True,parents=True)
else:
    out.mkdir(exist_ok=resume,parents=True)
seed=361216
torch.manual_seed(seed)
torch.set_num_threads(2)
torch.backends.cuda.enable_flash_sdp(True)
manifest=json.loads((data/'manifest.json').read_text())
assert manifest['vocabulary']==hashlib.sha256((data/'vocab.json').read_bytes()).hexdigest()
if 'ART_TOKENS' in os.environ:
    CONFIG=dict(CONFIG,vocab=manifest['size'],context=max(CONFIG['context'],math.ceil(manifest['all']['max']/16)*16))
assert manifest['all']['max']<=CONFIG['context']
def save(name,obj):
    tmp=out/(name+'.tmp')
    with tmp.open('wb') as f:
        torch.save(obj,f)
        f.flush();os.fsync(f.fileno())
    tmp.replace(out/name)
def log(**info):
    text=json.dumps(dict(unix=time.time(),**info),allow_nan=False)
    with (out/'events.jsonl').open('a') as f:f.write(text+'\n')
    print(text,flush=True)
def dataset(split):
    flat=[];offset=[];sizes=[];base=0
    for file in manifest['files']:
        if file['split']!=split:continue
        def load(ext,dtype):
            buf=(data/(file['stem']+'.'+ext)).read_bytes()
            assert hashlib.sha256(buf).hexdigest()==file[ext]
            return np.frombuffer(buf,dtype)
        tokens=load('bin','<u2')
        ix=load('idx','<u4').reshape(-1,3)
        flat.append(tokens);offset.append(ix[:,1].astype(np.int64)+base);sizes.append(ix[:,2].astype(np.int32))
        base+=len(tokens)
    sizes=np.concatenate(sizes)
    assert len(sizes)==manifest['splits'][split]['rows'] and sizes.sum()==base
    flat=torch.from_numpy(np.concatenate(flat).astype(np.int16)).cuda()
    return flat,torch.from_numpy(np.concatenate(offset)).cuda(),torch.from_numpy(sizes).cuda(),sizes
batch_tokens=24576
def plan(sizes,subset=None,seed=seed):
    gen=np.random.default_rng(seed)
    order=gen.permutation(len(sizes))
    if subset:order=order[:subset]
    order=order[np.argsort(sizes[order],kind='stable')]
    result=[]
    end=len(order)
    while end:
        width=math.ceil((int(sizes[order[end-1]])-1)/16)*16
        n=max(1,batch_tokens//width)
        ids=order[max(0,end-n):end]
        result.append((torch.from_numpy(ids.copy()),width,int(sizes[ids].sum())-len(ids)))
        end-=len(ids)
    random.Random(seed).shuffle(result)
    return result
positions=torch.arange(CONFIG['context']+1,device='cuda')
def batch(ds,spec):
    flat,offset,lens,_=ds
    ids,width,count=spec
    ids=ids.cuda(non_blocking=True)
    pos=positions[:width+1]
    ix=offset[ids,None]+pos
    valid=pos<lens[ids,None]
    rows=torch.where(valid,flat[ix.clamp_max(flat.numel()-1)],0).long()
    return rows[:,:-1],rows[:,1:],count
model=Model(**CONFIG).cuda()
params=sum(p.numel() for p in model.parameters())
opt=torch.optim.AdamW([dict(params=[p for p in model.parameters() if p.ndim>1],weight_decay=.1),
                       dict(params=[p for p in model.parameters() if p.ndim==1],weight_decay=0.)],
                      lr=.0008,betas=(.9,.95),fused=True)
train=dataset('train');val=dataset('validation')
steps=plan(train[-1],seed=seed+epoch-1)
assert sum(b[2] for b in steps)==manifest['splits']['train']['tokens']-len(train[-1])
probe=plan(val[-1],768)
config=dict(model=CONFIG,parameters=params,seed=seed,steps=len(steps),batch_tokens=batch_tokens,
            vocabulary=manifest['vocabulary'],train_targets=sum(b[2] for b in steps),lr=.0008)
if 'ART_TOKENS' in os.environ:
    config['dataset']=hashlib.sha256((data/'manifest.json').read_bytes()).hexdigest()
def loss(x,y):
    with torch.autocast('cuda',dtype=torch.bfloat16):
        logits=model(x)
        return F.cross_entropy(logits.flatten(0,1),y.reshape(-1),ignore_index=0,reduction='sum')
@torch.no_grad()
def evaluate(ds,items):
    model.eval()
    total=torch.zeros((),device='cuda');count=0
    for spec in items:
        x,y,n=batch(ds,spec)
        total+=loss(x,y);count+=n
    model.train()
    return total.item()/count
begin=0;tokens=0;best=float('inf')
if extend:
    previous=Path(sys.argv[3])
    ck=torch.load(previous/'latest.pt',map_location='cpu',weights_only=True)
    assert ck['config']==config and ck['step']==len(steps) and ck.get('epoch',1)==epoch-1
    model.load_state_dict(ck['model']);opt.load_state_dict(ck['opt'])
    del ck
    (out/'config.json').write_text(json.dumps(dict(**config,epoch=epoch,parent=str(previous)),indent=2))
    log(step=0,tokens=0,validation=evaluate(val,probe),epoch=epoch,**config)
elif resume:
    ck=torch.load(out/'latest.pt',map_location='cpu',weights_only=True)
    assert ck['config']==config and ck.get('epoch',1)==epoch
    model.load_state_dict(ck['model']);opt.load_state_dict(ck['opt'])
    begin,tokens,best=ck['step'],ck['tokens'],ck['best']
    del ck
else:
    (out/'config.json').write_text(json.dumps(config,indent=2))
    log(step=0,tokens=0,validation=evaluate(val,probe),**config)
start=last=time.monotonic()
window=0;cum=torch.zeros((),device='cuda')
for i in range(begin,len(steps)):
    step=i+1
    phase=max(0,(step-500)/(len(steps)-500))
    lr=.0008*min(1,step/500)*(.1+.9*.5*(1+math.cos(math.pi*phase)))
    if epoch>=10:
        lr=5e-6
    elif epoch>1:
        cycle_start=2 if epoch<=5 else 6
        initial,peak,floor=(8e-5,3.2e-4,2e-5) if epoch<=5 else (2e-5,6e-5,5e-6)
        elapsed=(epoch-cycle_start)*len(steps)+step-1
        phase=max(0,(elapsed-500)/(4*len(steps)-501))
        lr=(initial+(peak-initial)*elapsed/500 if elapsed<500
            else floor+(peak-floor)*.5*(1+math.cos(math.pi*phase)))
    for group in opt.param_groups:group['lr']=lr
    opt.zero_grad(set_to_none=True)
    x,y,n=batch(train,steps[i])
    value=loss(x,y)
    (value/n).backward()
    norm=torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
    opt.step()
    tokens+=n;window+=n;cum+=value.detach()
    if step in (1,10,25) or step%100==0 or step==len(steps):
        avg=cum.item()/window
        assert math.isfinite(avg) and math.isfinite(norm.item())
        now=time.monotonic()
        log(step=step,tokens=tokens,train=avg,lr=lr,norm=norm.item(),
            targets_sec=round(window/(now-last)),elapsed=now-start,peak_mib=torch.cuda.max_memory_allocated()//2**20)
        cum.zero_();window=0;last=now
    if step==100 or step%500==0 or step==len(steps):
        check=evaluate(val,probe)
        log(step=step,tokens=tokens,validation=check)
        ck=dict(config=config,model=model.state_dict(),step=step,tokens=tokens,epoch=epoch)
        if check<best:
            best=check
            save('best.pt',ck)
        save('latest.pt',dict(**ck,best=best,opt=opt.state_dict()))
        if step%4000==0:save('step-%05d.pt'%step,ck)
        last=time.monotonic()
assert tokens==config['train_targets']
if epoch>1:
    log(step=len(steps),tokens=tokens,epoch=epoch,full_validation=evaluate(val,plan(val[-1])),complete=True)
    sys.exit(0)
ck=torch.load(out/'best.pt',weights_only=True,map_location='cpu')
model.load_state_dict(ck['model'])
test=dataset('test')
log(step=len(steps),tokens=tokens,best_step=ck['step'],full_validation=evaluate(val,plan(val[-1])),
    test=evaluate(test,plan(test[-1])),complete=True)
