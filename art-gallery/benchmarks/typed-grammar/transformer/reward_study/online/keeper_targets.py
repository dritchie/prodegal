"""Choose weakly covered, distinct keeper sets from the latest ballot."""
import numpy as np,json
from pathlib import Path
from tiers import fit_tiers

def targets(root,d,step):
    read=lambda p:json.loads(p.read_text())
    b=d.parent/f'blind{step}'
    h=np.load(b/'refit.npz')
    prior={Path(k).name for p in root.glob('online-*/groups.json') for g in read(p) for k in g['images']}
    pool={}
    for p in sorted(b.glob('[0-9]*-*.npz')):
        z=np.load(p)
        for k,s,x in zip(z['hashes'],z['sig'],z['tips']):pool[str(k)]=(s,x)
    sig,x=map(np.stack,zip(*(v for k,v in pool.items() if k not in prior)))
    rows=[]
    rng=np.random.default_rng(step)
    offset=len(h['x'])-160
    for i,r in enumerate(read(root/f'online-blind{step}/results.json')):
        for t in r['keepers']:
            if not t['keep']:continue
            key=t['image']
            train=h['groups'][:,0,0]//4!=offset//4+i
            w=fit_tiers(h['x'],h['groups'][train],h['targets'][train],h['weights'][train],l2=float(h['l2']))
            sim=sig@pool[Path(key).name][0]
            valid=sim<.96
            score=x[valid]@w
            sim=sim[valid]
            n=round(len(sim)*.1)
            near=lambda s:np.partition(s,-5)[-5:].mean()
            coverage=near(sim[score.argsort()[-n:]])
            ref=np.array([near(rng.choice(sim,n,replace=False)) for _ in range(1000)])
            rows.append(dict(src=key.replace('/','/detail/')+'.webp',step=step,group=i+1,percentile=float((ref<=coverage).mean()),gap=float(coverage-ref.mean())))
    rows.sort(key=lambda r:(r['percentile'],r['gap']))
    (d/'coverage.json').write_text(json.dumps(rows))
    unique={}
    for r in rows:unique.setdefault(r['group'],r)
    return list(unique.values())[:10]
