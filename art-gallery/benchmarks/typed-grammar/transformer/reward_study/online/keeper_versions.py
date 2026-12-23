"""Locked rolling-origin keeper benchmarks. Only linear R0 drives the policy."""
import numpy as np
from keeper_retro import d,out,read,save,features,experiment,train_grid,cache,predict,sigmoid,evaluate
from keeper_e10_train import fit
root=d/'versions'
root.mkdir(exist_ok=True)
r2=root/'R2'
# The DPP branch restarted from 1000 after the archive run reached 2500.
FLOOR_REVIEWS=(1250,1500,1750,3620)
def review_order(step):
    return 2501 if step==1250 else step
def build(through=500, floor_steps=(), direct=False):
    folder=r2 if through==500 else root/f'through-{through}'
    if floor_steps:
        assert through==1250 and tuple(floor_steps)==FLOOR_REVIEWS[:len(floor_steps)]
        folder=root/f'floor-{floor_steps[-1]}'
    if direct:
        assert tuple(floor_steps)==FLOOR_REVIEWS
        folder=root/'direct1750-3620'
    if (folder/'model.npz').exists() and (folder/'cv.json').exists():return
    folder.mkdir(exist_ok=True)
    a=np.load(d/'split.npz')
    b=np.load(d/'retro/split.npz')
    v=read(d/'votes.json')
    x=features(0,len(a['ids']),'features',list(map(str,a['ids'])),v['hashes'])
    extra=features(12,12+len(b['keys']),'review-features',b['keys'],b['hashes'])
    family=b['family']
    labels=b['labels']
    hashes=b['hashes']
    if through>500:
        import gzip,json
        from keeper_retro import records
        from keeper_e10_train import sequence_families
        seq=[]
        batches={}
        for i in v['viewed']:
            if i//64 not in batches:batches[i//64]=json.loads(gzip.decompress((d/f'{i//64}.json.gz').read_bytes()))['rows']
            seq.append(batches[i//64][i%64]['ids'])
        reviews=[int(f.stem.split('-')[1]) for f in root.glob('review-*.json')]
        steps=[250,500]+sorted((s for s in reviews if 500<review_order(s)<=review_order(through)),key=review_order)
        assert steps[-1]==through
        for step in steps:
            rows=list(records(step))
            seq.extend(r[0] for r in rows)
            if step>500:
                extra=np.vstack([extra,native(step,read(d/f'eval{step}/predictions.json'))])
                labels=np.r_[labels,[r[2] for r in rows]]
                hashes=np.r_[hashes,[r[4] for r in rows]]
        for step in floor_steps:
            rows=list(records(step, floor=True))
            seq.extend(r[0] for r in rows)
            hashes=np.r_[hashes,[r[4] for r in rows]]
            labels=np.r_[labels,[r[2] for r in rows]]
            native_floor=features(12,12+len(rows),f'review-features--floor{step}',[r[5] for r in rows],[r[4] for r in rows])
            extra=np.vstack([extra,native_floor])
        if direct:
            base=d/'direct1750-3620'
            plan=read(base/'plan.json')
            votes=read(base/'votes.json')
            assert votes['hashes']==[r['sha'] for r in plan] and votes['viewed']==list(range(1500))
            keys=['blind-direct1750-3620-v2/'+r['digest'] for r in plan]
            batches={p.stem:read(p)['ids'] for p in base.glob('*-3?.json')}
            for r in plan:
                k,i=r['name'].rsplit('-',1)
                seq.append(batches[k][int(i)])
            hashes=np.r_[hashes,votes['hashes']]
            labels=np.r_[labels,np.isin(np.arange(len(plan)),votes['keepers'])]
            extra=np.vstack([extra,features(12,12+len(plan),'review-features--direct1750-3620',keys,votes['hashes'])])
        family=sequence_families(seq)
    f=family[len(x):]
    assignment=dict(zip(family,a['fold']))
    assignment.update(zip(f,b['extra']))
    rng=np.random.default_rng(500501)
    for label in (True,False):
        for ix,g in enumerate(rng.permutation(sorted(set(f[labels==label])-set(assignment)))):
            assignment[g]=1+ix%4
    seen=set(v['hashes'])
    use=[]
    for g,h in zip(f,hashes,strict=True):
        use.append(h not in seen and assignment[g]!=0)
        seen.add(h)
    mask=np.r_[np.ones(len(x),bool),use]
    family=family[mask]
    fold=np.array([assignment[g] for g in family])
    x=np.vstack([x,extra])[mask]
    y=np.r_[a['labels'],labels][mask]
    assert np.array_equal(fold[:len(a['ids'])],a['fold']) and sum(fold==0)==835
    assert not set(family[fold==0])&set(family[fold!=0])
    print('training',sum(fold!=0),sum(y[fold!=0]),'excluded',use.count(False),flush=True)
    np.savez(folder/'split.npz',family=family,fold=fold,y=y,mask=mask)
    w,bias,s,report=experiment(x,y,fold)
    np.savez(folder/'linear.npz',weight=w,bias=bias)
    save(folder/'linear.json',report)
    print('linear',report['reg'],report['test'],flush=True)
    u,c=fit(x,y,fold!=0,.05)
    train_grid(x,y,fold,family,folder,x@u+c)

def versions(step):
    yield 'R0',d/'keeper.npz',cache/'model.npz'
    if step>250:yield 'R1',d/'retro/linear.npz',d/'retro/model.npz'
    if step>500:yield 'R2',r2/'linear.npz',r2/'model.npz'
    for folder in sorted(root.glob('through-*'),key=lambda p:review_order(int(p.name.split('-')[1]))):
        if review_order(int(folder.name.split('-')[1]))<review_order(step) and (folder/'model.npz').exists():
            yield ('DPP through-1250' if folder.name=='through-1250' else folder.name),folder/'linear.npz',folder/'model.npz'

def scores(x,step):
    result={}
    for name,linear,experts in versions(step):
        with np.load(linear) as a:
            result[name+' linear']=x@a['weight']+a['bias']
        with np.load(experts) as m:
            result[name+' MoE']=predict(x,m)[0]
    return result

def summarize(y,models):
    return {name:evaluate(y,s) for name,s in models.items()}

def publish():
    a=np.load(cache/'holdout.npz')
    groups={'Permanent holdout':summarize(a['y'],scores(a['x'],10**9))}
    for f in sorted(root.glob('review-*.json'),key=lambda f:int(f.stem.split('-')[1])):
        groups.update(read(f))
    save(out/'versions.json',groups)

def native(step,plan):
    keys=[f"blind{step}-v2/"+r['digest'] for r in plan]
    hashes=[r['sha'] for r in plan]
    if step in (250,500):
        b=np.load(d/'retro/split.npz')
        start=0 if step==250 else 762
        assert list(b['hashes'][start:start+len(plan)])==hashes
        return features(12,1540,'review-features',b['keys'],b['hashes'])[start:start+len(plan)]
    folder=f'review-features-{step}'
    if not all((d/folder/str(i)/'sig.npz').exists() for i in range(12,12+len(plan),192)):
        from keeper_e10_prefetch import main
        main(step)
    return features(12,len(plan)+12,folder,keys,hashes)

def benchmark(step,voted):
    base=d/('eval2' if step==250 else f'eval{step}')
    plan=read(base/'predictions.json')
    file=base/'version-scores.npz'
    if not file.exists():
        if voted and step>500:raise ValueError('Missing pre-vote model predictions')
        samples={}
        for k in (0,step):
            for b in range(3):
                z=np.load(base/f'{k}-{b}.npz')
                for i,t,h in zip(z['valid'],z['tips'],z['hashes'],strict=True):
                    samples[f'{k}-{b}-{i}']=(t,str(h))
        assert all(samples[r['name']][1]==r['digest'] for r in plan)
        x=np.array([samples[r['name']][0] for r in plan],float)
        roll=scores(x,step)
        np.testing.assert_allclose(sigmoid(roll['R0 linear']),[r['score'] for r in plan],atol=1e-6)
        full=scores(native(step,plan),step)
        np.savez(file,hashes=[r['sha'] for r in plan],names=list(roll),
                 rollout=np.stack(list(roll.values())),native=np.stack(list(full.values())))
    if not voted:return
    z=np.load(file)
    vote=read(base/'votes.json')
    assert list(z['hashes'])==vote['hashes']==[r['sha'] for r in plan]
    y=np.isin(np.arange(len(plan)),vote['keepers']).astype(float)
    policy=np.array([r['policy'] for r in plan])
    save(out/f'blind{step}-v2'/'models.json',dict(names=z['names'].tolist(),
          rollout=sigmoid(z['rollout']).tolist(),native=sigmoid(z['native']).tolist()))
    groups={}
    for resolution in ('rollout','native'):
        for label,mask in [('Combined',policy>=0),('RL',policy==step),('Pretrained',policy==0)]:
            groups[f'{step} · {resolution} · {label}']=summarize(y[mask],dict(zip(z['names'],z[resolution][:,mask])))
    save(root/f'review-{step}.json',groups)
    publish()

def floor_scores(x, target):
    """Include only prior ballots, ordered by branch chronology."""
    result=scores(x,1250)
    for label,path in [('Original DPP 1250',root/'through-1250')]+[
            (f'Floor {s}',root/f'floor-{s}') for s in FLOOR_REVIEWS if s<target]:
        with np.load(path/'linear.npz') as a:
            result[label+' linear']=x@a['weight']+a['bias']
        with np.load(path/'model.npz') as m:
            result[label+' MoE']=predict(x,m)[0]
    return result
