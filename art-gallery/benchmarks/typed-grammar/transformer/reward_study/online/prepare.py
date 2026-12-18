"""Run from reward_study with POOL pointing at the independent candidate cache."""
from pathlib import Path
import os,json,zipfile
import numpy as np
read=lambda p:json.loads(p.read_text())
src=Path('models163')
dst=Path('online/round0')
dst.mkdir(exist_ok=True)
root=Path('../../../../dist/graph-training/rloo')
pool=Path(os.environ['POOL'])
shards=sorted((src/'pool').glob('?-??.metrics'))
records=[r for f in shards for r in read(f)]
old={r['id'] for g in read(Path('models85/study05/five.json'))+read(Path('models122/six.json')) for r in g['rows']}
old.update(k for g in read(src/'seven.json') for k in g['ids'])
cache=np.load(pool/'features.npz')
prior={k.split('/')[-1] for k in read(Path('models122/probe_keys.json'))}
ix=[i for i,k in enumerate(cache['ids']) if k not in prior and not k.startswith('rl')]
x=np.vstack([*[np.load(f.with_suffix('.npy')) for f in shards],cache['x'][ix]])
p=np.vstack([[r['p'] for r in records],cache['p'][ix]])
names=[r['id'] for r in records]+cache['ids'][ix].tolist()
kind=np.array(['epoch' if r['step']==0 else 'other' for r in records]+['grammar' if k.startswith('grammar') else 'authored' for k in names[len(records):]])
rng=np.random.default_rng(425912)
free=(kind!='other')&(p.max(1)>.38)
for batch in np.array_split(x[[k in old for k in names]],40):
    free[(x@batch.T).max(1)>.95]=False
style=p.argmax(1)
# Reserve unjudged, unscored baseline candidates for future matched checkpoint comparisons.
reserve=[]
for t in range(5):
    options=np.flatnonzero(free&(kind=='epoch')&(style==t))
    r=rng.choice(options,30,replace=False)
    reserve.extend(r)
    free[(x@x[r].T).max(1)>.96]=False
groups=[]
for t in range(5):
    for source in ['grammar','authored']+['epoch']*6:
        for attempt in range(200):
            eligible=free&(style==t)
            seeds=np.flatnonzero(eligible&(kind==source))
            assert len(seeds),(t,source)
            g=[rng.choice(seeds)]
            while len(g)<4:
                cand=np.flatnonzero(eligible&(kind=='epoch'))
                dist=1-x[cand]@x[g].T
                cost=dist.mean(1)+.3*np.linalg.norm(p[cand]-p[g[0]],axis=1)
                ok=np.where(dist.min(1)>.095)[0]
                if not len(ok):break
                g.append(rng.choice(cand[ok[np.argsort(cost[ok])[:5]]]))
            if len(g)==4:break
        assert len(g)==4
        free[(x@x[g].T).max(1)>.95]=False
        rng.shuffle(g)
        groups.append(dict(style=t,images=[names[i] for i in g],sources=kind[g].tolist()))
rng.shuffle(groups)
flat=[k for g in groups for k in g['images']]
assert len(set(flat))==160 and set(flat).isdisjoint(old)
(dst/'plan.json').write_text(json.dumps(groups))
(dst/'anchors.json').write_text(json.dumps([names[i] for i in reserve]))
(dst/'files.txt').write_text(''.join(k+'.webp\n' for k in flat if k.startswith('0-')))
with zipfile.ZipFile(pool/'images.zip') as z:
    for k in flat:
        if not k.startswith('0-'):(dst/(k+'.webp')).write_bytes(z.read(k))
print(len(groups),len(reserve))
