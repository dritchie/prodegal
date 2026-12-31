"""Three matched supervised-restart trials, launched in keeper12088 via portable/watch.py."""
from grammar_reuse_fp import enable_fp32
from grammar_variance_trace import *
from grammar_dino import DinoDPP,REV
from grammar_patches import mid,tips,sig
from dpp_reward import credit
import grammar_reuse as policy
from PIL import Image
import inspect,fcntl,copy
sys.path.insert(0,str(Path('../../../../renderer').resolve()))
from renderer import Renderer
from grammar_pilot_guard import guard_palette
guard_palette()

extended='--to250' in sys.argv
triple='--triple' in sys.argv
sat='--sat' in sys.argv
prune='--prune' in sys.argv
coverage='--coverage' in sys.argv
nearest='--nearest' in sys.argv
assert not (coverage and nearest)
tips_only=coverage or nearest
mmd='--mmd' in sys.argv or tips_only
assert not mmd or ('--continuous' in sys.argv and not (triple or sat or prune or extended))
assert not prune or sat
assert not sat or triple
out=Path('nearest9' if nearest else 'coverage9' if tips_only else 'sl9' if '--supervised' in sys.argv else 'mmd9' if mmd else 'prune9' if prune else 'sat9' if sat else 'triple9' if triple else 'continuous9' if '--continuous' in sys.argv else 'pilot250' if extended else 'pilot50')
out.mkdir(exist_ok=True)
if prune:
    import grammar_prune_reward as pruning
    bridge=pruning.pruning_bridge
    prior=json.loads((out/'prior.json').read_text())
worker='PRODEGAL_RENDER_FD' in os.environ
dual='--dual-render' in sys.argv
split_generation='--split-generation' in sys.argv
if split_generation:
    assert dual and coverage
if not worker:
    guard=(out/'lock').open('a')
    fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
if dual or worker:
    assert coverage
    import grammar_dual
original_hidden=Network.hidden
enable_fp32()
policy.amp=False
net=policy.net
ref=copy.deepcopy(net).requires_grad_(False)
schema=json.loads((root/'schema.json').read_bytes())
data=SimpleNamespace(schema=schema,vocab=schema['vocab'])
ids={v:i for i,v in enumerate(data.vocab)}
dino=None if tips_only else DinoDPP('.')
if nearest:
    import grammar_nearest
elif coverage:
    from grammar_coverage import Coverage
    target=Coverage('coverage-target.npz')
elif mmd:
    from grammar_mmd import Target,LAMBDA
    target=Target(out/'target.npz')
if triple:
    from grammar_triple import Triple
    mixture=Triple(dino,ref,data.vocab,original_hidden,saturated=sat)
    if sat:
        from grammar_breadth import Breadth
        breadth=Breadth(out/'reference.npz')
head=np.load('active3/combo_moe10-0.npz')
assert np.array_equal(head['config'],[4,1,.01])
arms={'baseline':(1,1e-6),'reuse':(2,1e-6),'double':(1,2e-6)}
B=128
if extended:
    del arms['double']
    source50=Path('pilot50')
    assert (source50/'done.json').exists()
    config=json.loads((source50/'config.json').read_bytes())
    assert config['batch']==B and config['dino']==REV
    for arm,(passes,lr) in arms.items():
        assert config['arms'][arm]==[passes,lr]
        dest=out/arm
        dest.mkdir(exist_ok=True)
        if (dest/'latest.pt').exists():continue
        state50=torch.load(source50/arm/'latest.pt',map_location='cpu',weights_only=True)
        assert state50['step']==len(state50['history'])==50
        assert state50['optimizer']['param_groups'][0]['lr']==lr
        assert max(int(v['step']) for v in state50['optimizer']['state'].values())==50*passes
        torch.save(state50,dest/'seed.tmp')
        (dest/'seed.tmp').replace(dest/'latest.pt')
        save(dest/'history.json',state50['history'])
        print('restored',arm,50,'batches',50*passes,'updates')
        del state50
    config.update(arms=arms,from_step=50,target=250,evaluation_seed=932501)
    save(out/'config.json',config)
# The portable sampler normally allocates BF16 KV buffers. Match replay precision.
source=inspect.getsource(generate)
assert "dtype=torch.bfloat16 if dev.type=='cuda' else torch.float32" in source
exec(source.replace("dtype=torch.bfloat16 if dev.type=='cuda' else torch.float32","dtype=torch.float32"),ev.__dict__)
original=ev.ask
def trace(proc,row):
    global state
    if 'actions' in row:
        for i,(r,x) in enumerate(zip(state,row['actions'])):
            if isinstance(r,list):hist[i].append((ids[x],0.,r))
            elif r and 'k' in r:hist[i].append((2,values.pop(0),[]))
        assert not values
    if prune and 'init' in row:row['retainNodes']=True
    state=original(proc,row)
    return state
def physical_trace(x,s):
    values.append(x)
    return physical(x,s)
ev.ask=trace
ev.physical=physical_trace
values=[]
def draw(js,seed,count=B):
    global hist
    hist=[[] for _ in range(count)]
    torch.manual_seed(seed)
    rows=ev.generate(net,data,js,count,2560)
    assert all(len(h)==r['length'] for h,r in zip(hist,rows))
    return rows,hist

def pixels(renderer,rows,folder,auditing=False):
    images={}
    crash=folder/('audit-recovery.json' if auditing else 'cuda-recovery.json')
    bad=json.loads(crash.read_bytes()) if crash.exists() else []
    def run(ix):
        if ix in bad:
            # A device assertion destroys the entire process context. On restart
            # bisect the same deterministic draw indices until the bad one is known.
            if len(ix)==1:rows[ix[0]]['error']='CUDA device assertion'
            else:run(ix[:len(ix)//2]);run(ix[len(ix)//2:])
            return
        try:
            batch,_=renderer.render([rows[i]['g'] for i in ix])
            for i,x in zip(ix,batch.permute(0,2,3,1).cpu().numpy()):images[i]=Image.fromarray(x)
        except Exception as e:
            if 'device-side assert' in str(e) or 'illegal memory access' in str(e):
                save(crash,bad+[ix])
                print('Isolating CUDA failure',folder,ix,flush=True)
                raise
            if isinstance(e,torch.cuda.OutOfMemoryError):torch.cuda.empty_cache()
            if len(ix)==1:rows[ix[0]]['error']=repr(e)[:300]
            else:run(ix[:len(ix)//2]);run(ix[len(ix)//2:])
    valid=[i for i,r in enumerate(rows) if 'g' in r]
    for j in range(0,len(valid),16):run(valid[j:j+16])
    if not auditing and not dual:assert len(images)>=.9*B
    return images
def predict(x,m):
    h=x-m['center']
    z=np.c_[h@m['basis'],np.ones(len(x))]*.15
    xx=np.c_[h,np.full(len(h),.1)]
    n=xx.shape[1]
    logits=[]
    for u in m['params']:
        gate,e=u[n:].reshape(2,17,4)
        p=z@gate;p=np.exp(p-p.max(1,keepdims=True));p/=p.sum(1,keepdims=True)
        logits.append(xx@u[:n]+(p*(z@e)).sum(1))
    return 1/(1+np.exp(-np.mean(logits,0)))

@torch.inference_mode()
def score(imgs):
    emb=[]
    for i in range(0,len(imgs),12):
        parts=[]
        for size in (448,224):
            arr=np.stack([np.asarray(im.resize((size,size),Image.Resampling.BILINEAR)) for im in imgs[i:i+12]])
            u=torch.from_numpy(arr).cuda().float().permute(0,3,1,2)/255
            mid.clear()
            v=tips(u)[2] if size==448 else sig(u*2-1).last_hidden_state
            parts.append(torch.stack([F.normalize(v.mean(1),dim=1),*mid],1))
        emb.append((torch.cat(parts,2).flatten(1)/math.sqrt(2)/math.sqrt(5)).cpu().numpy())
    features=np.concatenate(emb)
    return predict(features,head),(None if tips_only else dino.encode(imgs)),features
if worker:
    if split_generation:
        with bridge() as worker_js:
            grammar_dual.serve(Renderer,pixels,score,net,worker_js,draw)
    else:
        grammar_dual.serve(Renderer,pixels,score)
    sys.exit(0)
pair=None
def collect(renderer,js,folder,seed,keep):
    global pair
    if dual and pair is None:pair=grammar_dual.Pair(split_generation)
    folder.mkdir(exist_ok=True,parents=True)
    cache=folder/'rollout.pt'
    if cache.exists():return torch.load(cache,weights_only=False)
    tick=time.monotonic()
    # Preserve the historical 128-wide seeded evaluation for direct comparisons.
    split=split_generation and not keep
    if split:
        rows,traces=pair.generate(net,js,seed,draw)
    else:
        rows,traces=draw(js,seed)
    generated=time.monotonic()
    if dual:
        images,rendered,q,features=pair.collect(renderer,rows,folder,pixels,score,predict,head)
        ix=sorted(images)
        x=None
    else:
        images=pixels(renderer,rows,folder)
        rendered=time.monotonic()
        ix=sorted(images)
        if triple:mixture.early=[]
        q,x,features=score([images[i] for i in ix])
    scored=time.monotonic()
    nodes=np.array([len(rows[i]['ops']) for i in ix])
    if not (out/'config.json').exists():
        assert folder.name=='initial'
        g=credit(q,x,nodes,1.,center=dino.center)[2]
        save(out/'config.json',dict(scale=float(1/g.std()),arms=arms,dino=REV,batch=B,seed=seed,
            center=hashlib.sha256(dino.center.tobytes()).hexdigest(),head=hashlib.sha256(Path('active3/combo_moe10-0.npz').read_bytes()).hexdigest()))
    cfg=json.load(open(out/'config.json'))
    if not tips_only:assert cfg['center']==hashlib.sha256(dino.center.tobytes()).hexdigest()
    assert cfg['head']==hashlib.sha256(Path('active3/combo_moe10-0.npz').read_bytes()).hexdigest()
    if nearest:
        r,v,nn_stats=grammar_nearest.compute(q,features)
    elif coverage:
        r,v,factor=target.compute(q,features,folder)
    elif mmd:
        r,v,discrepancy=target.compute(q,features)
        assert np.isclose(r.mean(),q.mean()-LAMBDA*discrepancy)
    elif triple:
        r,v,g,c,u=mixture.compute(q,x,nodes,cfg['scale'],traces,ix)
        if keep:np.savez(folder/'kernels.npz',early=mixture.features[1],graph=mixture.features[2])
    else:
        r,v,g,c,u=credit(q,x,nodes,cfg['scale'],center=dino.center)
    diagnostics={}
    if prune:
        start=time.monotonic()
        costs,diagnostics=pruning.audit(rows,ix,images,seed,prior,lambda msg:original(js,msg),
            lambda alt:pixels(renderer,alt,folder,auditing=True))
        base=v.copy()
        r,v=pruning.subtract(r,v,costs)
        c=c+costs
        assert np.allclose(v-base,(costs.mean()-costs)*len(v)/(len(v)-1))
        diagnostics.update(auditSeconds=time.monotonic()-start,advShift=float(np.std(v-base)))
    adv=np.zeros(B) if mmd else np.full(B,-10.)
    adv[ix]=v
    assert np.isfinite(adv).all()
    if not tips_only:
        z=x/np.linalg.norm(x,axis=1,keepdims=True)
        z-=dino.center;z/=np.linalg.norm(z,axis=1,keepdims=True)
        sim=z@z.T;np.fill_diagonal(sim,-1)
    meta=dict(valid=len(ix),quality=float(q.mean()),reward=float(r.mean()) if mmd else float((r.sum()-10*(B-len(ix)))/B),
        utility=float(r.mean()) if mmd else float((u*cfg['scale']*len(ix)-c.sum()-10*(B-len(ix)))/B),
        nodes=float(nodes.mean()),diversity=None if tips_only else float(1-sim.max(1).mean()),generate=generated-tick,render=rendered-generated,score=scored-rendered,
        solid=sum(im.getextrema()[0][0]==im.getextrema()[0][1] and all(l==h for l,h in im.getextrema()) for im in images.values()))
    if split:
        meta.update(splitGeneration=True,weightSync=pair.sync_seconds,
                    shardLengths=[max(map(len,h)) for h in (traces[:64],traces[64:])])
    if nearest:meta.update(nn_stats)
    elif coverage:meta.update(calibration=factor,creditStd=float(r.std()))
    elif mmd:meta.update(mmd2=discrepancy,mmdTerm=-LAMBDA*discrepancy)
    meta.update(diagnostics)
    if sat:meta.update(breadth.measure(x,q))
    for k,i in enumerate(ix):
        rows[i].update(q=float(q[k]),reward=float(r[k]),nodes=int(nodes[k]))
        if keep:images[i].save(folder/f'{i}.webp','WEBP',lossless=True,method=1)
    np.savez(folder/'features.npz',x=features if tips_only else x,q=q,ix=ix,nodes=nodes)
    with gzip.open(folder/'rows.gz','wt') as f:json.dump(rows,f)
    tmp=cache.with_suffix('.tmp')
    torch.save((traces,adv,meta),tmp);tmp.replace(cache)
    return traces,adv,meta

def replay(traces,adv):
    policy.traces=traces
    items=[];drift=0.;count=0
    with torch.no_grad():
        order=sorted(range(B),key=lambda i:len(traces[i]))
        for j in range(0,B,8):
            ix=order[j:j+8]
            inp=policy.inputs(ix)
            old=policy.forward(inp)
            policy.net=ref
            z=(policy.forward(inp)-old).double()
            policy.net=net
            drift+=(z.expm1()-z).sum().item()
            count+=len(z)
            items.append((inp,old,torch.tensor(adv[ix],device='cuda').float()))
    return items,drift/count
def run():
    with bridge() as js, Renderer('cuda',microbatch=16,cpu_workers=4,resolution=384) as renderer:
        if (out/'done.json').exists():return
        if extended:
            start=min(len(json.load(open(out/arm/'history.json'))) for arm in arms)+1
        else:
            first=collect(renderer,js,out/'initial',814000,True)
            print('initial',first[2])
            start=1
        for step in range(start,251 if extended else 51):
            for arm,(passes,lr) in arms.items():
                if (out/'STOP').exists():return
                folder=out/arm;folder.mkdir(exist_ok=True)
                ck=folder/'latest.pt'
                state=torch.load(ck,weights_only=True,map_location='cpu') if ck.exists() else None
                if state and state['step']>=step:
                    if state['step']==step:save(folder/'history.json',state['history'])
                    continue
                assert (state['step'] if state else 0)==step-1
                net.load_state_dict(state['model'] if state else policy.initial)
                opt=torch.optim.AdamW(net.parameters(),lr=lr,weight_decay=0.,fused=True)
                history=state['history'] if state else []
                if state:opt.load_state_dict(state['optimizer'])
                traces,adv,meta=first if step==1 else collect(renderer,js,folder/f'b{step}',814000+step-1,False)
                t=time.monotonic()
                items,kl=replay(traces,adv)
                if step==1:assert kl<1e-7
                for _ in range(passes):norm=policy.update(items,opt,'global')
                monitor=policy.evaluate(items)
                assert np.isfinite(monitor['kl']) and any(not torch.equal(p,p0) for p,p0 in zip(net.parameters(),ref.parameters()))
                record=dict(meta,step=step,kl=kl,grad=norm,update=time.monotonic()-t,ess=monitor['ess'],clip=monitor['clip'])
                del items
                history.append(record)
                tmp=ck.with_suffix('.tmp')
                torch.save(dict(step=step,model=net.state_dict(),optimizer=opt.state_dict(),history=history),tmp)
                tmp.replace(ck)
                if extended and step%50==0:
                    snap=folder/f'policy-{step}.pt'
                    if not snap.exists():os.link(ck,snap)
                save(folder/'history.json',history)
                print(arm,step,record,time.ctime())
        for arm in ['initial',*arms]:
            net.load_state_dict(policy.initial if arm=='initial' else torch.load(out/arm/'latest.pt',map_location='cpu',weights_only=True)['model'])
            stats=[]
            for j in range(4):
                if (out/'STOP').exists():return
                traces,adv,meta=collect(renderer,js,out/arm/f'eval{j}',(932501 if extended else 928301)+j,True)
                items,kl=replay(traces,adv)
                del items
                stats.append(dict(meta,kl=kl))
                save(out/arm/'eval.json',stats)
                print('evaluation',arm,j,stats[-1])
        save(out/'done.json',dict(finished=time.ctime()))
if __name__=='__main__':run()
