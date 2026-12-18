"""Run from the selection85 directory. Freeze hidden predictions separately from the blind manifest."""
from pathlib import Path
import json, numpy as np
from PIL import Image
files=sorted(Path('.').glob('?-??.metrics'))
rows=[r for f in files for r in json.loads(f.read_text())]
X=np.concatenate([np.load(f.with_suffix('.npy')) for f in files])
assert len(rows)==len(X)==20000
s,p,m=[np.array([r[k] for r in rows]) for k in ('s','p','m')]
late=np.array([r['step']==3565 for r in rows])
style=p.argmax(1)
rng=np.random.default_rng(289514)
free=(p.max(1)>.42)&(m[:,2]>.035)
groups=[]
for t in range(5):
    ix=np.flatnonzero(style==t)
    q=np.zeros_like(s)
    q[ix]=s[ix].argsort(0).argsort(0)/len(ix)
    raw,lin,net,adapt=q.T
    pool=(style==t)&free
    # Separate rhythmic fields from images with locally concentrated detail.
    rhythm=np.zeros(len(s))
    for i in np.flatnonzero(pool&(net>.65)):
        y=np.asarray(Image.open(rows[i]['id']+'.webp').convert('L').resize((64,64)),float)
        dy,dx=np.gradient(y)
        energy=np.hypot(dx,dy).reshape(8,8,8,8).mean((1,3))
        a=abs(np.fft.rfft2(y-y.mean()))**2
        a[:2,:2]=a[-1:,:2]=0
        rhythm[i]=a.max()/(a.sum()+1e-8)-.22*energy.std()/(energy.mean()+1e-8)
    low,high=np.quantile(rhythm[pool&(net>.65)],[.34,.66])
    for kind in ['late','rhythm','conflict','pressure','control']:
        for rep in range(4):
            if kind=='late':
                rules=[late&(net<.55),late&(net>.35),~late&(net>.75),~late&(net<.6)]
            elif kind=='rhythm':
                rules=[(net>.65)&(rhythm>=high),(net>.65)&(rhythm<=low)]*2
            elif kind=='conflict':
                rules=[(a>.90)&(b<.72) for a,b in [(net,raw),(raw,net),(lin,adapt),(adapt,lin)]]
            elif kind=='pressure':
                v=[net,lin,adapt,net][rep]
                rules=[v>.97,(v>.44)&(v<.7),v>.90,(v>.44)&(v<.7)]
            else:rules=[style==t]*4
            for attempt in range(200):
                g=[]
                for rule in rules:
                    ids=np.flatnonzero(rule&pool&free)
                    if g:
                        dist=1-X[ids]@X[g].T
                        ids=ids[(dist.min(1)>.095)]
                    if not len(ids):break
                    if g:
                        cost=np.linalg.norm(p[ids]-p[g[0]],axis=1)+3*(1-X[ids]@X[g].T).mean(1)
                        ids=ids[np.argsort(cost)[:3]]
                    g.append(int(rng.choice(ids)))
                if len(g)==4:break
            assert len(g)==4,(t,kind,rep)
            free[(X@X[g].T).max(1)>.952]=False
            rng.shuffle(g)
            groups.append(dict(kind=kind,style=t,rep=rep,rows=[rows[i] for i in g],
                split='test' if kind=='control' or rep==0 else 'train'))
rng.shuffle(groups)
assert len({r['id'] for g in groups for r in g['rows']})==400
Path('five.json').write_text(json.dumps(groups))
