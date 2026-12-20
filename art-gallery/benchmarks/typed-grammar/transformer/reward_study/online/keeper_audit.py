"""Offline SigLIP coverage of prior keepers. No ballot generation or training writes."""
import json
from pathlib import Path
import numpy as np
from tiers import fit_tiers
from PIL import Image
root=Path('../../../../dist/graph-training/rloo')
dest=root/'keepers750'
dest.mkdir(exist_ok=True)
read=lambda p:json.loads(p.read_text())
prior={Path(k).name for p in root.glob('online-*/groups.json') if p.parent.name not in ('online-keeper750','online-blind1000') for g in read(p) for k in g['images']}
h=np.load('online/blind750/refit.npz')
files=[];hashes=[];xs=[];vs=[];sources=[]
for step in [250,500,750]:
    d=Path(f'online/blind{step}')
    for policy in (0,step):
        for batch in range(3):
            stem=f'{policy}-{batch}'
            z=np.load(d/(stem+'.npz'))
            for i,k,x,v in zip(z['valid'],z['hashes'],z['tips'],z['sig'],strict=True):
                files.append(d/f'{stem}-{i}.webp')
                hashes.append(str(k));xs.append(x);vs.append(v);sources.append(policy)
def norm(x):
    x=np.array(x,dtype=float)
    return x/np.linalg.norm(x,axis=1,keepdims=True)
sig=norm(vs);x=norm(xs)
seen=set()
pool=[]
for i,k in enumerate(hashes):
    if k not in seen and k not in prior:pool.append(i)
    seen.add(k)
pool=np.array(pool)
keep=h['keep'][h['keep'][:,1]==1,0]
assert len(keep)==28
keys=[k for study in ('fresh00','blind250','blind500','blind750') for g in read(root/f'online-{study}/groups.json') for k in g['images']]
assert len(keys)==len(h['x'])
rng=np.random.default_rng(4750)
rows=[]
for i in keep:
    # Exclude the keeper's entire set, including ties, when fitting the comparison head.
    train=h['groups'][:,0,0]//4!=i//4
    w=fit_tiers(h['x'],h['groups'][train],h['targets'][train],h['weights'][train],l2=float(h['l2']))
    j=hashes.index(Path(keys[i]).name)
    sim=sig[pool]@sig[j]
    valid=sim<.96
    candidates=pool[valid]
    sim=sim[valid]
    score=x[candidates]@w
    n=round(len(score)*.1)
    top=score.argsort()[-n:]
    near=lambda a:np.partition(a,-5)[-5:].mean()
    coverage=near(sim[top])
    # Compare generation alone at matched sample counts, independently of the head.
    policy=np.asarray(sources)[candidates]
    base,current=(sim[policy==q] for q in (0,750))
    size=min(len(base),len(current))
    local=np.random.default_rng(750+i)
    generation=[float(np.mean([near(local.choice(a,size,replace=False)) for _ in range(100)]))
                for a in (base,current)]
    # Uniform samples without replacement, matched in count to the top decile.
    rand=np.array([near(sim[rng.choice(len(score),n,replace=False)]) for _ in range(1000)])
    neighbors=[]
    for idx in sim.argsort()[::-1]:
        p=candidates[idx]
        if neighbors and (sig[[q['index'] for q in neighbors]]@sig[p]).max()>=.96:continue
        neighbors.append(dict(index=int(p),src=hashes[p]+'.webp',similarity=float(sim[idx]),pct=float((score<score[idx]).mean()),policy=sources[p]))
        if len(neighbors)==4:break
    for q in neighbors:
        (dest/q['src']).write_bytes(files[q['index']].read_bytes())
    rank=int((h['x'][i//4*4:i//4*4+4]@w>h['x'][i]@w+1e-8).sum()+1)
    rows.append(dict(src=keys[i].replace('/','/detail/')+'.webp',step=(i//160).item()*250,group=int((i//4)%40+1),
        rank=rank,generation=generation,pct=float((score<x[j]@w).mean()),coverage=float(coverage),random=float(rand.mean()),percentile=float((rand<=coverage).mean()),neighbors=neighbors))
rows.sort(key=lambda r:r['coverage']-r['random'])
(dest/'data.json').write_text(json.dumps(dict(pool=len(pool),rows=rows),allow_nan=False))
print(len(pool),sum(r['percentile']<.1 for r in rows),sum(r['rank']>1 for r in rows))
for r in rows[:8]:print(r['step'],r['group'],r['rank'],*[round(r[k],3) for k in ('pct','coverage','random','percentile')])
print('similarity',np.percentile([r['neighbors'][2]['similarity'] for r in rows],[0,25,50,100]))
