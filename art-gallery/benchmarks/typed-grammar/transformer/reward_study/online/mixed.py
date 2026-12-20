"""Split evaluation and acquisition. Run from reward_study, with new draw batches 3+."""
from pathlib import Path
import numpy as np,json,sys,os,subprocess
from collections import Counter
from adaptive import families
from tiers import fit_tiers
from review_pixels import prepare_details
from full_features import extract
target=int(sys.argv[1])
study=('adaptive' if target==750 else 'blind')+str(target)
def need_more():
    if os.getenv('BLIND_RUN') and '--check' not in sys.argv:
        batch=1+max(int(p.stem.split('-')[1]) for p in d.glob('0-*.npz'))
        if batch+3<=min(100,target):
            subprocess.run([sys.executable,'online/refill.py',str(target),str(batch)],
                           env=dict(os.environ,BLIND_STUDY=study),check=True)
            os.execv(sys.executable,[sys.executable,*sys.argv])
    raise RuntimeError('Sample more paired batches to meet the quotas')
base=Path('online')
d=base/study
root=Path('../../../../dist/graph-training/rloo')
out=root/('online-'+study)
read=lambda f:json.loads(f.read_text())
assert not (out/'groups.json').exists()
prior={Path(k).name for p in root.glob('online-*/groups.json') for g in read(p) for k in g['images']}
# Exclude previously displayed trend images even if they were not ranked.
for p in root.glob('trends/*/data.json'):
    prior.update(r['digest'] for r in read(p)['rows'])
records=[]
for policy in (0,target):
    for path in sorted(d.glob(f'{policy}-*.npz')):
        z=np.load(path)
        for i,h,v,x in zip(z['valid'],z['hashes'],z['sig'],z['tips'],strict=True):
            records.append((f'{path.stem}-{i}',str(h),policy,v,x))
names,keys,pol,sig,x=map(np.array,zip(*records))
cnt=Counter(keys)
free=np.array([k not in prior and cnt[k]==1 and not (d/'failed'/k).exists() for k in keys])
proto=np.load(next((base/'round1/rloo.rWm79o/styles').glob('*.npz')))['text'].mean(1)
style=(sig@(proto/np.linalg.norm(proto,axis=1,keepdims=True)).T).argmax(1)
family=families(d,names)
for policy in (0,target):
    print(policy,np.bincount((family*5+style)[free&(pol==policy)],minlength=20).reshape(4,5),flush=True)
sim=sig@sig.T
rng=np.random.default_rng(875100+target)
a,b=np.triu_indices(4,1)
def candidates(pool,blind):
    # Random seed plus visually related, distinct neighbors, without aesthetic scoring.
    pool=np.flatnonzero(pool)
    if len(pool)<4:return np.empty((0,4),int)
    sets=[]
    for _ in range(420 if not blind else 80):
        g=[]
        for policy in (rng.permutation([0,0,target,target]) if blind else [target]*4):
            ix=pool[pol[pool]==policy]
            if g:
                s=sim[ix][:,g]
                good=np.flatnonzero(s.max(1)<.915)
                ix=ix[good[s[good].mean(1).argsort()[-8:]]]
            if not len(ix):break
            g.append(int(rng.choice(ix)))
        if len(g)==4:
            sets.append(g)
            if blind:break
    return np.array(sets,dtype=int).reshape(-1,4)

def choose(t,f,kind):
    ix=available&(style==t)&(family==f)
    if kind!='blind':ix&=pol==target
    options=candidates(ix,kind=='blind')
    if not len(options):
        if kind=='blind':raise ValueError((kind,t,f))
        need_more()
    if kind=='uncertain':
        # Reward sign disagreement and large spread in predicted preference probability.
        margins=pred[options[:,a]]-pred[options[:,b]]
        q=(margins>0).mean(2)
        spread=(1/(1+np.exp(-margins))).var(2)
        value=(4*q*(1-q)*spread).mean(1)
        g=options[value.argmax()]
    elif kind=='high':
        g=options[score[options].mean(1).argmax()]
    else:g=options[0]
    available[sim[g].max(0)>.96]=False
    groups.append((kind,t,f,g))

# Four matched blind sets per style. Alternate which mapping is used in each arm.
for attempt in range(40):
    available=free.copy()
    groups=[]
    mapped=rng.permutation([1,1,1,2,2])
    try:
        for t,m in enumerate(mapped):
            choose(t,int(m),'blind')
            for _ in range(3):choose(t,0,'blind')
        break
    except ValueError:
        if attempt==39:need_more()
assert len(groups)==20
# Only now load any aesthetic scores.
h=np.load(base/f'fresh{target}/prior.npz' if target in (1000,1250) else base/f'blind{target}/refit.npz')
score=x@h['weight']
def bootstrap():
    ix=rng.integers(len(h['groups']),size=len(h['groups']))
    return fit_tiers(h['x'],h['groups'][ix],h['targets'][ix],h['weights'][ix],l2=float(h['l2']))
heads=np.stack([bootstrap() for _ in range(64)]).T
pred=x@heads
for t,m in enumerate(mapped):
    choose(t,0,'random')
    choose(t,0,'high')
    choose(t,0,'uncertain')
    choose(t,3-int(m),'uncertain')
order=[]
for _ in range(10):
    u=rng.permutation([0,0,target,target])
    order.extend([u,target-u])
rng.shuffle(order)
rng.shuffle(groups)
plan=[];manifest=[];flat=[]
for j,(kind,t,f,g) in enumerate(groups):
    rng.shuffle(g)
    if kind=='blind':
        pool=g.tolist()
        g=np.array([pool.pop(next(i for i,k in enumerate(pool) if pol[k]==s)) for s in order.pop()])
    assert all(style[g]==t) and all(family[g]==f) and sim[g[a],g[b]].max()<.915
    current=(pol[g]==target).tolist()
    assert sum(current)==(2 if kind=='blind' else 4)
    plan.append(dict(kind=kind,style=t,mapping=f,current=current,files=names[g].tolist()))
    manifest.append(dict(family=f'{study}-{j+1}',images=[out.name+'/'+k for k in keys[g]],prompt=False,askKeep=True,ranking='tiers'))
    flat.extend(g)
assert len(set(keys[flat]))==160 and not order
assert np.bincount(style[flat]).tolist()==[32]*5
assert np.bincount(family[flat],minlength=4).tolist()==[120,20,20,0]
def audit(p,s):
    p=p.reshape(40,4,-1)
    q=(p[:,a]>p[:,b]).mean(2)
    for kind in ['blind','uncertain','high','random']:
        mask=np.array([r['kind']==kind for r in plan])
        print(kind,mask.sum(),'split',((q[mask]>=.25)&(q[mask]<=.75)).sum(),'of',6*mask.sum(),'mean',round(s.reshape(40,4)[mask].mean(),3),flush=True)
audit(pred[flat],score[flat])
if '--check' in sys.argv:sys.exit()
out.mkdir(exist_ok=True)
(d/'plan.json').write_text(json.dumps(plan))
np.savez(d/'selection.npz',heads=heads,weight=h['weight'],rollout=score[flat],keys=keys[flat])
prepare_details(d,out,plan,manifest,blind=True)
extract(d,out/'detail',keys[flat])
z=np.load(d/'full_features.npz')
assert list(z['hashes'])==[k for g in manifest for k in g['detailHashes']]
review=z['x']@h['weight']
audit(z['x']@heads,review)
np.savez(d/'predictions.npz',review=review,rollout=score[flat])
tmp=out/'groups.tmp'
tmp.write_text(json.dumps(manifest))
tmp.replace(out/'groups.json')
