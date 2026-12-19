"""Replay completed blind studies chronologically after running blind_results.py.
Use original rollout features to match the inputs available during training.
"""
import json
from pathlib import Path
import numpy as np
from fit import fit

base=Path('online')
root=Path('../../../../dist/graph-training/rloo')
dest=base/'feedback'
read=lambda p:json.loads(p.read_text())
X=np.load(base/'round6/train.npy')
old=np.load(base/'round6/head.npz')
G=old['groups']
w=old['weight']
assert np.allclose(fit(X,G),w)
seen={k.split('/')[-1] for i in range(7) for g in read(root/f'online-{i:02}/groups.json') for k in g['images']}
def evaluate(z,groups):
    a,b=groups.reshape(-1,2).T
    best=groups[:,0,0]
    return dict(correct=int(sum(z[a]>z[b])),pairs=len(a),favorites=int(sum(z[best]==z.reshape(-1,4).max(1)[best//4])),sets=len(best),loss=float(np.logaddexp(0,z[b]-z[a]).mean()))
studies=[]
def study_order(p):
    name=p.parent.name[7:]
    return int(name.removeprefix('blind').removeprefix('adaptive')),name.startswith('adaptive')
paths=[p for kind in ('blind','adaptive') for p in root.glob(f'online-{kind}*/results.json')]
# The KL restart follows the entire original run despite resetting the step counter.
for p in sorted(paths,key=lambda p: (study_order(p)[0]==250,study_order(p))):
    step,adaptive=study_order(p)
    study=p.parent.name[7:]
    identifier=study if adaptive else step
    ballot=read(p)
    manifest=read(p.parent/'groups.json')
    assert len(ballot)==len(manifest)==40
    cache=dest/f'{identifier}.npz'
    if cache.exists():
        data=np.load(cache)
        hashes=data['hashes'].tolist()
        x=data['x'].astype(float)
    else:
        plan=read(base/f'{study}/plan.json')
        vec=[]
        hashes=[]
        for g in plan:
            for name in g['files']:
                batch,i=name.rsplit('-',1)
                z=np.load(base/f'{study}/{batch}.npz')
                j,=np.flatnonzero(z['valid']==int(i))
                vec.append(z['tips'][j])
                hashes.append(str(z['hashes'][j]))
        x=np.array(vec,dtype=float)
    assert x.shape==(160,768) and np.allclose(np.linalg.norm(x,axis=1),1)
    assert hashes==[k.split('/')[-1] for g in manifest for k in g['images']]
    assert len(set(hashes))==160 and not seen.intersection(hashes)
    seen.update(hashes)
    pairs=[]
    for i,(r,g) in enumerate(zip(ballot,manifest)):
        assert r['number']==i+1 and r['images']==g['images']
        if r['reason'] is not None:continue
        b,l=[4*i+g['images'].index(r[k]) for k in ('best','worst')]
        m,n=[j for j in range(4*i,4*i+4) if j not in (b,l)]
        pairs.append([(b,l),(b,m),(b,n),(m,l),(n,l)])
    if not pairs:continue
    groups=np.array(pairs)
    result=dict(step=step,study=study,baseline=evaluate(x@old['weight'],groups),updated=evaluate(x@w,groups))
    frozen=dest/f'predictions-{identifier}.npz'
    if frozen.exists():
        z=np.load(frozen)
        assert np.allclose(z['baseline'],x@old['weight']) and np.allclose(z['updated'],x@w)
    print(result)
    studies.append(result)
    G=np.concatenate([G,groups+len(X)])
    X=np.vstack([X,x])
    l2=.125 if adaptive or step==250 or step>1525 else 1.
    w=fit(X,G,l2=l2)
    np.savez(dest/f'head-{identifier}.npz',weight=w,groups=G,l2=l2)
assert studies
from diagnostics import diagnostics
from family_report import family_report
diag=diagnostics(X,G,w,l2=l2)
hits=diag['correct']
report=dict(l2=l2,studies=studies,rankings=len(G),pairs=len(G)*5,cv=hits,
            diagnostics=diag,families=family_report(base,root,studies))
reg=dest/'regularization.json'
if reg.exists():report['regularization']=read(reg)
capacity=dest/'capacity.json'
if capacity.exists():
    report['experiment']=json.loads(capacity.read_text())
print(len(G),len(G)*5,hits)
np.save(dest/'train.npy',X)
np.savez(dest/'head.npz',weight=w,groups=G,l2=l2)
(dest/'report.json').write_text(json.dumps(report))

(root/'feedback.json').write_text(json.dumps(report))
# Score pending comparisons without opening an export or adding rows to training.
for f in dest.glob('[0-9]*.npz'):
    step=int(f.stem)
    if any(s['study']==f'blind{step}' for s in studies):continue
    manifest=read(root/f'online-blind{step}/groups.json')
    z=np.load(f)
    assert z['hashes'].tolist()==[k.split('/')[-1] for g in manifest for k in g['images']]
    frozen=dest/f'predictions-{step}.npz'
    if not frozen.exists():
        np.savez(frozen,baseline=z['x']@old['weight'],updated=z['x']@w)
    assert np.allclose(np.load(frozen)['updated'],z['x']@w)
