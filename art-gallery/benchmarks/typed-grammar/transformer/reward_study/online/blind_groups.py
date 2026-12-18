"""Create a held-out checkpoint test. Run from reward_study after blind_draw.py."""
import json,hashlib
from pathlib import Path
import numpy as np
from PIL import Image

import sys
target=int(sys.argv[1]) if len(sys.argv)>1 else 275
assert target>0
d=Path(f'online/blind{target}')
root=Path('../../../../dist/graph-training/rloo')
out=root/f'online-blind{target}'
out.mkdir(exist_ok=True)
prior={k.split('/')[-1] for i in range(7) for g in json.loads((root/f'online-{i:02}/groups.json').read_text()) for k in g['images']}
if target==525:
    prior.update(k.split('/')[-1] for g in json.loads((root/'online-blind275/groups.json').read_text()) for k in g['images'])
    prior.update(hashlib.sha256(Image.open(f).convert('RGB').tobytes()).hexdigest()[:20] for f in (root/'online-07').glob('*.webp'))
if target not in (275,525):
    prior.update(hashlib.sha256(Image.open(f).convert('RGB').tobytes()).hexdigest()[:20] for f in root.glob('online-0?/*.webp') if '-' in f.stem)
    for prior_file in root.glob('online-*/groups.json'):
        if prior_file.parent!=out:
            prior.update(k.split('/')[-1] for g in json.loads(prior_file.read_text()) for k in g['images'])
names=[]
sig=[]
pol=[]
for step in (0,target):
    for b in range(3):
        z=np.load(d/f'{step}-{b}.npz')
        sig.extend(z['sig'])
        names.extend(f'{step}-{b}-{i}' for i in z['valid'])
        pol.extend([step]*len(z['valid']))
sig=np.array(sig,dtype=float)
pol=np.array(pol)
proto=np.load(next(Path('online/round1/rloo.rWm79o/styles').glob('*.npz')))
text=proto['text'].mean(1)
style=(sig@(text/np.linalg.norm(text,axis=1,keepdims=True)).T).argmax(1)
for step in (0,target):print(step,np.bincount(style[pol==step]))
rng=np.random.default_rng(813000+target)
free=np.ones(len(sig),bool)
digests=[hashlib.sha256(Image.open(d/(name+'.webp')).convert('RGB').tobytes()).hexdigest()[:20] for name in names]
free &= np.array([h not in prior and digests.count(h)==1 for h in digests])
print('excluded',sum(~free))
groups=[]
# Randomize the anchor source and use the same nearest-neighbor rule for either source.
for t in rng.permutation(np.tile(np.arange(5),8)):
    for attempt in range(200):
        group=[]
        for step in rng.permutation([0,0,target,target]):
            pool=np.flatnonzero(free&(pol==step)&(style==t))
            if group:
                dist=1-sig[pool]@sig[group].T
                good=np.flatnonzero(dist.min(1)>.085)
                pool=pool[good[dist[good].mean(1).argsort()[:8]]]
            if not len(pool):break
            group.append(int(rng.choice(pool)))
        if len(group)==4:break
    assert len(group)==4,t
    free[(sig@sig[group].T).max(1)>.96]=False
    groups.append(group)
# Independent presentation order with balanced positions.
orders=[]
for _ in range(20):
    a=rng.permutation([0,0,target,target])
    orders.extend([a,target-a])
rng.shuffle(orders)
manifest=[]
key=[]
sheet=Image.new('RGB',(1000,680),'#292929')
seen=set()
for j,(g,order) in enumerate(zip(groups,orders,strict=True)):
    imgs=[]
    files=[]
    for i,s in enumerate(order):
        k=int(rng.choice([n for n in g if pol[n]==s]))
        g.remove(k)
        files.append(names[k])
        f=d/(names[k]+'.webp')
        im=Image.open(f).convert('RGB')
        h=hashlib.sha256(im.tobytes()).hexdigest()[:20]
        assert h not in seen|prior
        seen.add(h)
        (out/(h+'.webp')).write_bytes(f.read_bytes())
        imgs.append(out.name+'/'+h)
        sheet.paste(im.resize((59,59)),(j%4*250+i*60,j//4*68))
    manifest.append(dict(family=f'blind{target}-{j+1}',images=imgs,prompt=False,askKeep=True))
    key.append(dict(files=files,style=int(style[k]),current=(order==target).tolist()))
assert len(seen)==160 and (np.array(orders).sum(0)==20*target).all()
(d/'plan.json').write_text(json.dumps(key))
if target not in (275,525) or not (out/'groups.json').exists():
    from review_pixels import prepare_details
    prepare_details(d,out,key,manifest,blind=True)
(out/'groups.json').write_text(json.dumps(manifest))
sheet.save(d/'sheet.jpg',quality=94)
