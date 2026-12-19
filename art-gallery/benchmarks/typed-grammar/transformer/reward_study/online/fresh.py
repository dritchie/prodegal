"""Fresh baseline ballot. Only policy 0 draws, no reward scores or prior votes."""
from pathlib import Path
import numpy as np,json,hashlib,subprocess,sys
from PIL import Image
from full_fresh import finish
root=Path('../../../../dist/graph-training/rloo')
out=root/'online-fresh00'
d=Path('online/fresh00')
for folder in (out,d):folder.mkdir(exist_ok=True)
read=lambda p:json.loads(p.read_text())
assert not (out/'groups.json').exists()
seen={Path(k).name for f in root.glob('online-*/groups.json') for r in read(f) for k in r['images']}
records=[]
for p in sorted(Path('online').glob('blind*/0-*.npz')):
    z=np.load(p)
    if 'hashes' not in z:continue
    batch=read(p.with_suffix('.json'))
    for i,h,x,v in zip(z['valid'],z['hashes'],z['tips'],z['sig']):
        path=p.with_name(f'{p.stem}-{i}.webp')
        if not path.exists() or h in seen:continue
        seen.add(h)
        records.append((path,h,x,v,dict(index=batch['start']+int(i),ids=batch['ids'][i],temp=1)))
paths,keys,x,v,req=zip(*records)
x=np.stack(x);v=np.stack(v)
text=np.load(next(Path('online/round1/rloo.rWm79o/styles').glob('*.npz')))['text'].mean(1)
style=(v@(text/np.linalg.norm(text,axis=1,keepdims=True)).T).argmax(1)
codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps([r['ids'] for r in req]).encode()))
flags=np.array([int('=map_hyperbolic(' in c)+2*int('=map_wallpaper(' in c) for c in codes])
free=np.ones(len(x),bool)
for old in [np.load('online/feedback/train.npy'),np.load('online/synthetic1275/inputs.npz')['x'].reshape(-1,768)]:
    free &= (x@old.T).max(1)<.985
print(np.bincount((style+flags*5)[free],minlength=20).reshape(4,5),flush=True)
rng=np.random.default_rng(902602)
groups=[]
for t in range(5):
    for f in [1,2]+[0]*6:
        pool=np.flatnonzero(free&(style==t)&(flags==f))
        for trial in range(300):
            g=[int(rng.choice(pool))]
            while len(g)<4:
                dist=1-v[pool]@v[g].T
                ok=np.flatnonzero(dist.min(1)>.085)
                if not len(ok):break
                g.append(int(rng.choice(pool[ok[dist[ok].mean(1).argsort()[:6]]])))
            if len(g)==4:break
        assert len(g)==4,(t,f,len(pool))
        free[(v@v[g].T).max(1)>.96]=False
        rng.shuffle(g)
        groups.append(g)
rng.shuffle(groups)
flat=np.ravel(groups)
assert len(set(flat))==160
requests=[req[i] for i in flat]
(d/'requests.json').write_text(json.dumps(requests))
np.savez(d/'features.npz',x=x[flat],keys=np.array(keys)[flat])
manifest=[]
plan=[]
for j,g in enumerate(groups):
    manifest.append(dict(family=f'fresh00-{j+1}',images=[out.name+'/'+keys[i] for i in g],prompt=False,askKeep=True))
    plan.append(dict(style=int(style[g[0]]),mapping=int(flags[g[0]]),files=[str(paths[i]) for i in g]))
    for i in g:
        assert hashlib.sha256(Image.open(paths[i]).convert('RGB').tobytes()).hexdigest()[:20]==keys[i]
        (out/(keys[i]+'.webp')).write_bytes(paths[i].read_bytes())
(d/'plan.json').write_text(json.dumps(plan))
if '--select' in sys.argv:sys.exit()
cache=d/'graphs.json'
if not cache.exists():
    raw=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','cd ~/prodegal; tools/node-v22.16.0-linux-x64/bin/node src/rloo.rWm79o/evaluate.mjs rollout'],input=(json.dumps(requests)+'\n').encode())
    assert len(json.loads(raw))==160
    cache.write_bytes(raw)
graphs=read(cache)
assert all(g['index']==r['index'] and g['stage']=='ready' for r,g in zip(requests,graphs,strict=True))
finish(d,out,manifest)
