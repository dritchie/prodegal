"""Blind comparisons. Run from reward_study after receiving the post-update features."""
from pathlib import Path
import json,hashlib,sys
import numpy as np
from PIL import Image
from fit import features,fit
read=lambda f:json.loads(f.read_text())
from round_paths import number, runs, second, rid, d, run, out, start, end
previous=Path('online/round1')
out.mkdir(exist_ok=True)
anchors=read(Path('online/round0/anchors.json'))
src=Path('models163')
records=[r for f in sorted((src/'pool').glob('0-??.metrics')) for r in read(f)]
index={r['id']:j for j,r in enumerate(records)}
ix=[index[k] for k in anchors]
sig=[np.concatenate([np.load(f) for f in sorted((src/'pool').glob('0-??.npy'))])[ix]]
tips=[np.concatenate([np.load(f)['x'] for f in sorted((src/'tips163').glob('*.npz'))[:10]])[ix]]
names=['anchors/'+k for k in anchors]
if second:
    # Hold back every previously displayed policy image, including unfiltered report previews.
    prev=Path(f'online/round{number-1}')
    old=prev/runs[number-1]
    oldbatches=range(start,start+3)
    used={k for g in read(prev/'plan.json') for k in g['files']}
    sig=[];tips=[];names=[]
    for b in oldbatches:
        z=np.load(old/f'features-{b}.npz')
        keep=[j for j,i in enumerate(z['valid']) if f'{old.name}/{b}-{i}' not in used and (b!=oldbatches[0] or j>=12)]
        sig.append(z['sig'][keep])
        tips.append(z['tips'][keep])
        names.extend(f'../{prev.name}/{old.name}/{b}-{i}' for i in z['valid'][keep])
boundary=len(names)
batches=range(end,end+3)
for b in batches:
    z=np.load(run/f'features-{b}.npz')
    sig.append(z['sig'])
    tips.append(z['tips'])
    names.extend(f'{run.name}/{b}-{i}' for i in z['valid'])
sig=np.vstack(sig).astype(float)
tips=np.vstack(tips).astype(float)
tips/=np.linalg.norm(tips,axis=1,keepdims=True)
current=np.arange(len(sig))>=boundary
proto=np.load(next((previous/'rloo.rWm79o/styles').glob('*.npz')))
txt=proto['text'].mean(1)
txt/=np.linalg.norm(txt,axis=1,keepdims=True)
p=np.exp((sig@txt.T)*float(proto['scale']))
p/=p.sum(1,keepdims=True)
style=p.argmax(1)
if not second:assert (style[:150]==np.repeat(range(5),30)).all()
head=np.load(prev/'head.npz' if second else 'online/round0/head.npz')
score=tips@head['weight']
x=np.load(prev/'train.npy') if second else features()
rng=np.random.default_rng(62160+int(rid))
gs=head['groups']
ensemble=tips@np.stack([fit(x,gs[rng.integers(len(gs),size=len(gs))]) for _ in range(16)],axis=1)
assert np.max(abs(score[boundary:]-[read(run/f'batch-{b}.json')['rows'][i]['tips'] for b in batches for i in np.load(run/f'features-{b}.npz')['valid']]))<.001
free=np.ones(len(sig),bool)
if second:
    # Avoid near copies of the previously reviewed policy samples.
    keys=[f'{old.name}/{b}-{i}' for b in oldbatches for i in np.load(old/f'features-{b}.npz')['valid']]
    shown=[i for i,k in enumerate(keys) if k in used]
    assert len(shown)==sum(sum(g['current']) for g in read(prev/'plan.json'))
    oldsig=np.vstack([np.load(old/f'features-{b}.npz')['sig'] for b in oldbatches])
    free[(sig@oldsig[shown].T).max(1)>.97]=False
    free[boundary:boundary+12]=False
plan=[]
# Select baseline comparisons before using any model predictions. Randomize source of first item.
for kind,count in [('checkpoint',15),('random',15),('high',5),('uncertain',5)]:
    for j in range(count):
        order=[True]*4
        if kind=='checkpoint':
            order=[True,True,False,False]
            rng.shuffle(order)
        need=sum(order)
        for attempt in range(100):
            options=[t for t in range(5) if (free&(style==t)&current).sum()>=need+1 and (kind!='checkpoint' or (free&(style==t)&~current).sum()>=2)]
            t=j%5 if j%5 in options and attempt<25 else rng.choice(options)
            g=[]
            for active in order:
                cand=np.where(free&(current==active)&(style==t))[0]
                if g:
                    dist=1-sig[cand]@sig[g].T
                    cost=dist.mean(1)+.3*np.linalg.norm(p[cand]-p[g].mean(0),axis=1)
                    good=np.flatnonzero(dist.min(1)>.085)
                    if not len(good):break
                    cand=cand[good[np.argsort(cost[good])[:8]]]
                if kind=='high' and not g:
                    q=cand[score[cand].argmax()]
                elif kind=='uncertain' and len(g)==1:
                    freq=(ensemble[cand]>ensemble[g[0]]).mean(1)
                    q=cand[abs(freq-.5).argmin()]
                else:q=rng.choice(cand)
                g.append(int(q))
            if len(g)==4:break
        assert len(g)==4
        free[(sig@sig[g].T).max(1)>.96]=False
        rng.shuffle(g)
        plan.append(dict(kind=kind,style=int(t),files=[names[i] for i in g],current=current[g].tolist(),score=score[g].tolist(),ix=g))
rng.shuffle(plan)
sheet=Image.new('RGB',(1000,680),'#292929')
manifest=[]
for j,g in enumerate(plan):
    imgs=[]
    for i,name in enumerate(g['files']):
        f=d/(name+'.webp')
        im=Image.open(f).convert('RGB')
        digest=hashlib.sha256(im.tobytes()).hexdigest()[:20]
        (out/(digest+'.webp')).write_bytes(f.read_bytes())
        imgs.append('online-'+rid+'/'+digest)
        sheet.paste(im.resize((59,59)),(j%4*250+60*i,j//4*68))
    manifest.append(dict(family='r'+rid+'-'+str(j+1),images=imgs,prompt=False,askKeep=True))
assert len({k for g in manifest for k in g['images']})==160
np.save(d/'features.npy',tips[[i for g in plan for i in g['ix']]])
(d/'plan.json').write_text(json.dumps(plan))
if number>=7:
    from review_pixels import prepare_details
    prepare_details(d,out,plan,manifest)
(out/'groups.json').write_text(json.dumps(manifest))
sheet.save(d/'sheet.jpg',quality=94)
print(len(names)-boundary, np.bincount(style[current]),np.bincount([g['style'] for g in plan]))
