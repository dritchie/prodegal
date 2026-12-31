"""Kalachakra continuous two-pass run. Launch under portable/watch.py with --continuous."""
import sys
import faulthandler
faulthandler.enable()
assert '--continuous' in sys.argv
sys.path.insert(0,"packages")
from grammar_pilot import *
import shutil
source=Path('pilot250')
cfg=(dict(arms={'reuse':[2,1e-6]},dino=REV,batch=B,evaluation_seed=932501,
    head=hashlib.sha256(Path('active3/combo_moe10-0.npz').read_bytes()).hexdigest())
    if tips_only else json.loads((source/'config.json').read_bytes()))
passes,lr=cfg['arms']['reuse']
assert (passes,lr)==(2,1e-6) and cfg['dino']==REV and cfg['batch']==B
config=dict(cfg,arms={'reuse':[passes,lr]},target=None,from_step=0 if triple else 250,weights=list(mixture.weights) if triple else [1.])
if nearest:
    config.pop('weights')
    config.pop('dino')
    config.update(from_step=0,objective='linear-exponential keeper quality minus nearest TIPS similarity',
        threshold=.5,slope=1.8,rate=18,weight=grammar_nearest.WEIGHT,kernel_scale=grammar_nearest.SCALE)
    if (out/'config.json').exists():assert json.loads((out/'config.json').read_bytes())==config
elif coverage:
    from grammar_coverage import LEVEL
    config.pop('weights')
    config.pop('dino')
    config.update(from_step=0,objective='C12 marginal coverage',window=128,median_load=LEVEL,
        target_sha256=hashlib.sha256(Path('coverage-target.npz').read_bytes()).hexdigest())
    if (out/'config.json').exists():assert json.loads((out/'config.json').read_bytes())==config
elif mmd:
    config.pop('weights')
    config.update(from_step=0,scale=1.,objective='raw keeper probability minus lambda times TIPS MMD squared',
        mmd_lambda=LAMBDA,target_sha256=hashlib.sha256((out/'target.npz').read_bytes()).hexdigest())
    if (out/'config.json').exists():assert json.loads((out/'config.json').read_bytes())==config
if prune:
    config.update(pruning=pruning.SETTINGS,prior=hashlib.sha256((out/'prior.json').read_bytes()).hexdigest())
if sat:
    config.update(curve='saturating exponential',tau=.125,anchor=.25)
    if (out/'config.json').exists():assert json.loads((out/'config.json').read_bytes())==config
save(out/'config.json',config)
ck=out/'latest.pt'
(out/'.backup-latest').touch()
if (triple or mmd) and not ck.exists():
    state=dict(step=0,history=[],model=policy.initial)
else:
    state=torch.load(ck if ck.exists() else source/'reuse/policy-250.pt',map_location='cpu',weights_only=True)
step=state['step']
history=state['history']
assert step==len(history)
if step:assert max(int(v['step']) for v in state['optimizer']['state'].values())==step*passes
net.load_state_dict(state['model'])
opt=torch.optim.AdamW(net.parameters(),lr=lr,weight_decay=0.,fused=True)
if step:opt.load_state_dict(state['optimizer'])
if coverage and step:target.history=state['coverage_load'].numpy()
del state
print('Restored',step,step*passes,'optimizer steps')
def annotate(r,folder):
    with gzip.open(folder/'rows.gz') as f:rows=json.load(f)
    valid=[x for x in rows if 'q' in x]
    counts=sorted(x['nodes'] for x in valid)
    assert len(counts)==r['valid'] and np.isclose(np.mean(counts),r['nodes'])
    r.update(counts=counts,hybrid=sum(any(k.startswith('hybrid/') for k in x['ops']) for x in valid)/len(valid),
        penalty=0. if mmd else float(.125*np.maximum(0,np.log2(np.array(counts)/32)).mean()))
for r in history:
    if 'counts' not in r:
        i=r['step']
        annotate(r,Path('pilot50/initial') if i==1 else (Path('pilot50') if i<=50 else source)/'reuse'/f'b{i}')
def publish():
    save(out/'history.json',history)
    if step>0 and step%250==0:
        snap=out/f'policy-{step}.pt'
        if not snap.exists():os.link(ck,snap)
publish()
with bridge() as js, Renderer('cuda',microbatch=16,cpu_workers=4,resolution=384) as renderer:
    if coverage and step==0 and not (out/'STOP').exists():
        collect(renderer,js,out/'warmup',813999,False)
        target.history=np.load(out/'warmup/load.npy')
        print('Coverage history initialized')
    while not (out/'STOP').exists():
        if step>0 and step%250==0:
            dest=out/str(step)
            if not (dest/'done.json').exists():
                stats=[]
                for j in range(4):
                    if (out/'STOP').exists():sys.exit(0)
                    folder=dest/'reuse'/f'eval{j}'
                    traces,adv,meta=collect(renderer,js,folder,cfg['evaluation_seed']+j,True)
                    items,kl=replay(traces,adv)
                    del items
                    annotate(meta,folder)
                    stats.append(dict(meta,kl=kl))
                    save(dest/'reuse/eval.json',stats)
                    print('Evaluation',step,j,meta['quality'])
                save(dest/'done.json',dict(finished=time.ctime()))
                continue
        step+=1
        folder=out/f'b{step}'
        traces,adv,meta=collect(renderer,js,folder,814000+step-1,False)
        annotate(meta,folder)
        t=time.monotonic()
        items,kl=replay(traces,adv)
        for _ in range(passes):norm=policy.update(items,opt,'global')
        monitor=policy.evaluate(items)
        del items
        assert np.isfinite([monitor['kl'],kl]).all()
        history.append(dict(meta,step=step,kl=kl,grad=norm,update=time.monotonic()-t,ess=monitor['ess'],clip=monitor['clip']))
        tmp=ck.with_suffix('.tmp')
        snapshot=dict(step=step,model=net.state_dict(),optimizer=opt.state_dict(),history=history)
        if coverage:
            target.history=np.load(folder/'load.npy')
            snapshot['coverage_load']=torch.from_numpy(target.history)
        torch.save(snapshot,tmp)
        tmp.replace(ck)
        publish()
        shutil.rmtree(folder)
        print(time.ctime(),step,meta['quality'],meta['utility'],kl)
