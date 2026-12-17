"""Ancestral sampling with optional online token masking. No retries or repair."""
from pathlib import Path
import argparse, json, time
import numpy as np
import torch
import torch.nn.functional as F
from model import Model

p=argparse.ArgumentParser()
p.add_argument('run',type=Path)
p.add_argument('--pilot',action='store_true')
p.add_argument('--count',type=int,default=1024)
p.add_argument('--latest',action='store_true')
p.add_argument('--constrained',type=Path,help='Separate evaluation directory')
p.add_argument('--structured',action='store_true')
p.add_argument('--extend-context', type=int, help='Increase inference context and preserve baseline batch RNG streams')
args=p.parse_args()
if args.structured and not args.constrained:p.error('--structured requires --constrained')
torch.set_num_threads(3)
device='cpu' if args.pilot else 'cuda'
ck=torch.load(args.run/('latest.pt' if args.latest else 'best.pt'),map_location='cpu',weights_only=True)
cfg=ck['config']['model']
original_limit=cfg['context']
if args.extend_context is not None:
    if args.extend_context <= original_limit or not args.constrained or args.pilot:
        p.error('--extend-context requires constrained GPU sampling above the trained context')
    cfg=dict(cfg,context=args.extend_context)
model=Model(**cfg)
model.load_state_dict(ck['model'])
model.eval().to(device)

# Keep high-frequency angle calculation identical to evaluation autocast.
root=(args.constrained or args.run)/('pilot' if args.pilot else 'raw')
root.mkdir(exist_ok=True,parents=True)
assert not any(root.iterdir())
vocab=json.loads(Path('data/tokens-v1/vocab.json').read_text())
assert cfg['vocab']==vocab['size']
if args.constrained:
    import constraints
    constraints.setup(vocab)
def memory(n,length):
    return [torch.empty((2,n,cfg['heads'],length,cfg['width']//cfg['heads']),
            dtype=torch.bfloat16 if device=='cuda' else torch.float32,device=device) for _ in range(cfg['layers'])]

@torch.inference_mode()
def check():
    # Compare the single-position KV cache to ordinary causal teacher forcing.
    check_ids=torch.arange(64,device=device).reshape(2,32)
    expected=model(check_ids).float()
    cache=memory(2,32)
    actual=torch.cat([model(check_ids[:,i:i+1],cache,i) for i in range(32)],1).float()
    d=(actual-expected).abs()
    print('Cache logit error: mean',d.mean().item(),'max',d.max().item(),flush=True)
    assert torch.isfinite(actual).all() and d.mean()<(.10 if device=='cuda' else .0001)
    # Hold kernel shape fixed when testing for leakage in BF16.
    changed=check_ids.clone()
    changed[:,4:]+=100
    assert torch.equal(expected[:,:4],model(changed)[:,:4].float())
    short=model(check_ids[:,:4]).float()
    print('Short prefix BF16/working precision max difference', (short-expected[:,:4]).abs().max().item())
    # Check variable lengths and cached logits in FP32 separately.
    cpu=Model(**cfg)
    cpu.load_state_dict(ck['model'])
    cpu.eval()
    ids=check_ids.cpu()
    full=cpu(ids)
    torch.testing.assert_close(full[:,:4],cpu(ids[:,:4]),atol=.0001,rtol=.0001)
    state=[torch.empty(c.shape) for c in cache]
    cached=torch.cat([cpu(ids[:,i:i+1],state,i) for i in range(32)],1)
    torch.testing.assert_close(full,cached,atol=.0001,rtol=.0001)
    print('FP32 prefix and cache checks passed',flush=True)

@torch.inference_mode()
def metrics():
    # Held-out teacher-forced measurements separate parameter entropy from syntax.
    ds=Path('data/tokens-v1')
    files=json.loads((ds/'manifest.json').read_text())['files']
    examples=[]
    for f in files:
        if f['split']!='validation':continue
        data=np.fromfile(ds/(f['stem']+'.bin'),dtype='<u2')
        for _,start,n in np.fromfile(ds/(f['stem']+'.idx'),dtype='<u4').reshape(-1,3):
            examples.append(data[start:start+n])
    examples.sort(key=len)
    total=torch.zeros(2048,3,dtype=torch.float64,device=device)
    for i in range(0,len(examples),32):
        part=examples[i:i+32]
        a=np.zeros((len(part),len(part[-1])),dtype=np.int64)
        for j,row in enumerate(part):a[j,:len(row)]=row
        a=torch.from_numpy(a).to(device)
        logits=model(a[:,:-1]).float().flatten(0,1)
        target=a[:,1:].reshape(-1)
        losses=F.cross_entropy(logits,target,reduction='none')
        total.index_add_(0,target,torch.stack((torch.ones_like(losses),losses,logits.argmax(-1)==target),1).double())
    total=total.cpu().numpy()
    groups={'operation':(32,212),'number':(212,1277),'reference':(1277,1789),
            'seed slot':(1789,1917),'enum':(1917,2048),'other':(2,32),'all':(2,2048)}
    out={}
    for key,(a,b) in groups.items():
        n,loss,hits=total[a:b].sum(0)
        out[key]=dict(n=int(n),loss=loss/n,accuracy=hits/n)
    (root/'tokens.json').write_text(json.dumps(out,indent=2))
    print(out,flush=True)

@torch.inference_mode()
def draw(n,temp):
    limit=cfg['context']
    buf=torch.ones((n,limit),dtype=torch.long,device=device)
    cache=memory(n,limit)
    active=torch.arange(n,device=device)
    done=torch.zeros(n,device=device,dtype=torch.bool)
    grammar=constraints.Batch(vocab,n,args.structured) if args.constrained else None
    baseline_rng=None
    for pos in range(limit-1):
        x=buf[:,pos:pos+1].index_select(0,active)
        scores=model(x,cache,pos)[:,0].float()/temp
        if grammar:
            scores.masked_fill_(~torch.from_numpy(grammar.allowed).to(device),-torch.inf)
        token=(scores-torch.empty_like(scores).exponential_().log()).argmax(-1)
        buf[active,pos+1]=token
        if grammar:grammar.step(token.tolist())
        done|=token==2
        if (pos+1)%64==0:
            keep=(~done).nonzero().flatten()
            if not keep.numel():break
            if keep.numel()<.8*active.numel():
                if grammar:grammar.prune(keep.tolist())
                active=active.index_select(0,keep)
                done=done.index_select(0,keep)
                for j in range(len(cache)):cache[j]=cache[j].index_select(1,keep)
        # Extra tail draws must not change the random stream of later batches.
        if limit>original_limit and pos+2==original_limit:
            baseline_rng=torch.cuda.get_rng_state()
    if baseline_rng is not None:
        torch.cuda.set_rng_state(baseline_rng)
    for row in buf.tolist():
        yield row[:row.index(2)+1] if 2 in row else row

with torch.autocast('cuda',dtype=torch.bfloat16,enabled=device=='cuda'):
    check()
    if not args.pilot and not args.constrained:metrics()
    started=time.monotonic()
    config=dict(step=ck['step'],seed=72017,context=cfg['context'],pilot=args.pilot)
    if args.constrained:config.update(constrained=True,structured=args.structured,checkpoint=str(args.run))
    (root/'config.json').write_text(json.dumps(config,indent=2))
    torch.manual_seed(config['seed'])
    batch=16 if args.pilot else 128
    with (root/'outputs.jsonl').open('x') as f:
        for temp,n in [(1.,args.count),(.85,args.count//2)]:
            for start in range(0,n,batch):
                for j,ids in enumerate(draw(min(batch,n-start),temp)):
                    f.write(json.dumps(dict(temp=temp,index=start+j,ids=ids),separators=(',',':'))+'\n')
                f.flush()
                print(temp,min(n,start+batch),round(time.monotonic()-started,1),'seconds',flush=True)
