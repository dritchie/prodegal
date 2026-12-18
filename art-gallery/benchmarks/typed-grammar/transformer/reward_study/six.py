"""Run from the selection85 directory. Freeze hidden predictions separately from the blind manifest."""
from pathlib import Path
import json, numpy as np
from PIL import Image
files=sorted(Path('.').glob('?-??.metrics'))
rows=[r for f in files for r in json.loads(f.read_text())]
X=np.concatenate([np.load(f.with_suffix('.npy')) for f in files])
old={r['id'] for g in json.loads(Path('five.json').read_text()) for r in g['rows']}
assert len(old)==400
p=np.array([r['p'] for r in rows])
style=p.argmax(1)
rng=np.random.default_rng(61022)
w=np.load('heads122.npz')
lin=X@w['linear']
net=np.tanh((X-w['mu'])/w['scale']@w['W']+w['bias'])@w['v']
free=(p.max(1)>.4)&np.array([r['m'][2]>.034 for r in rows])
for chunk in np.array_split(X[[r['id'] in old for r in rows]],10):
    free[(X@chunk.T).max(1)>.95]=False
groups=[]
for t in range(5):
    ix=np.flatnonzero(style==t)
    a,b=np.zeros((2,len(X)))
    for v,q in [(lin,a),(net,b)]:q[ix]=v[ix].argsort().argsort()/len(ix)
    for kind,n in [('control',12),('tail',6),('conflict',9)]:
        for rep in range(n):
            for attempt in range(150):
                g=[]
                for j in range(4):
                    ids=np.flatnonzero(free&(style==t))
                    if g:
                        dist=1-X[ids]@X[g].T
                        ids=ids[dist.min(1)>.10]
                    if not len(ids):break
                    if kind=='tail' and j<2:ids=ids[np.argsort(-a[ids])[:max(10,len(ix)//50)]]
                    if kind=='conflict' and j<2:ids=ids[np.argsort((a-b)[ids]*(-1)**j)[:max(15,len(ix)//20)]]
                    if g:
                        cost=np.linalg.norm(p[ids]-p[g[0]],axis=1)+3*(1-X[ids]@X[g].T).mean(1)
                        ids=ids[np.argsort(cost)[:5]]
                    g.append(int(rng.choice(ids)))
                if len(g)==4:break
            assert len(g)==4
            free[(X@X[g].T).max(1)>.95]=False
            rng.shuffle(g)
            groups.append(dict(kind=kind,style=t,split='test' if rep<{'control':5,'tail':2,'conflict':2}[kind] else 'train',
                rows=[dict(rows[i],linear=lin[i],net=net[i],pct=a[i]) for i in g]))
assert len({r['id'] for g in groups for r in g['rows']}-old)==540
rng.shuffle(groups)
groups=[dict(g,uid=i) for i,g in enumerate(groups)]
repeats=[]
for t in range(5):
    for kind in ['control','tail','conflict']:
        g=next(g for g in groups[:95] if g['style']==t and g['kind']==kind)
        repeats.append(dict(g,split='repeat',rows=[g['rows'][i] for i in np.roll(np.arange(4),int(rng.integers(1,4)))]))
for g in sorted(repeats,key=lambda g:g['uid']):
    groups.insert(int(rng.integers(g['uid']+45,len(groups)+1)),g)
Path('six.json').write_text(json.dumps(groups))
