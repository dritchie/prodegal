"""Unfiltered study pools, all scored by the same pre-ballot reward head."""
import numpy as np,json,sys,subprocess,re,hashlib
from pathlib import Path
from PIL import Image
from collections import Counter
target=int(sys.argv[1])
base=Path('online')
root=Path('../../../../dist/graph-training/rloo')
keeper='--keeper' in sys.argv
dual='--dual' in sys.argv
if keeper:assert target>0 and not dual
floor='--floor' in sys.argv
def draws(step):
    if floor and (step==0 or step>=1250):return base/f'keeper_e10_live/eval-floor{step or target}'
    if keeper:return base/'keeper_e10_live'/('eval2' if (step or target)==250 else f'eval{step or target}')
    return base/f'dual{step or target}' if dual else base/f'blind{step or target}'
dest=root/f'dual{target}'/'trends' if dual else root/'trends'/str(target)
if keeper:dest=root/f'keeper-e10/live/trends{target}'
if floor:dest=root/f'keeper-e10/live/trends-floor{target}'
if '--audit' in sys.argv:dest=root/f'keeper-e10/live/audit{target}'
dest.mkdir(exist_ok=True,parents=True)
read=lambda f:json.loads(f.read_text())
head=np.load(base/'keeper_e10_live/rl2/head.npz' if keeper else draws(target)/'head.npz')
if '--floor' in sys.argv:head=np.load(base/'keeper_e10_live/versions/through-1000/linear.npz')
moe=None
if floor and target>=2000:
    from floor_live_moe import probabilities
    moe=dict(np.load(base/'keeper_e10_live/versions'/('direct1750-3620' if target>3620 else 'floor-1750')/'model.npz'))
w=head['weight']
def score(x):
    if moe is not None:return float(probabilities(np.asarray(x)[None,:],moe)[0])
    v=float(x@w)
    return float(1/(1+np.exp(-v-head['bias']))) if keeper else v
proto=np.load(next((base/'round1/rloo.rWm79o/styles').glob('*.npz')))
txt=proto['text'].mean(1)
txt/=np.linalg.norm(txt,axis=1,keepdims=True)
def pool(step,audit=None):
    d=draws(step)
    names=[];sig=[];tips=[];ids=[]
    for b in range(3):
        if audit:
            key=str(step+b)
            z=np.load(audit/f'features-{key}.npz')
            seq=read(audit/f'batch-{key}.json')['ids']
        else:
            key=f'{step}-{b}'
            z=np.load(d/(key+'.npz'))
            seq=read(d/(key+'.json'))['ids']
        names.extend(f'{key}-{i}' for i in z['valid'])
        ids.extend(seq[i] for i in z['valid'])
        sig.extend(z['sig']);tips.extend(z['tips'])
    sig=np.array(sig,dtype=float)
    dist=1-sig@sig.T
    np.fill_diagonal(dist,2)
    codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps(ids).encode()))
    a=[]
    for i,(name,code) in enumerate(zip(names,codes,strict=True)):
        lines=code.splitlines()[:-1]
        raw=[l.split('=')[1].split('(')[0] for l in lines]
        ops=[re.sub(r'\d+$','',o) for o in raw]
        refs=[[int(r) for r in re.findall(r'@(\d+)',l)] for l in lines]
        depth=[]
        for r in refs:depth.append(1+max([depth[j] for j in r],default=0))
        # Topology ignores parameters but retains operation order and wiring.
        shape=' '.join(o+str(r) for o,r in zip(raw,refs))
        a.append(dict(name=name,score=score(tips[i]),code=code,ops=sorted(set(ops)),shape=shape,nodes=len(lines),depth=depth[-1],
            shared=int(any(v>1 for v in Counter(j for row in refs for j in row).values())),
            layers=ops.count('layer'),maps=sum(o.startswith('map_') for o in ops),
            style=int((sig[i]@txt.T).argmax()),nn=float(np.partition(dist[i],4)[:5].mean())))
    return sorted(a,key=lambda r:-r['score'])
from texture import texture,attribution
def measure(r,d):
    im=Image.open(d/(r['name']+'.webp')).convert('RGB')
    r['spread']=float(texture(im)[1])
    # Match historical descriptor scale while retaining the original for hashes and display.
    metric=im.resize((192,192),Image.Resampling.BOX) if im.size==(384,384) else im
    x=np.asarray(metric,dtype=np.float32)/255
    y=x@np.array([.2126,.7152,.0722],dtype=np.float32)
    chroma=x.max(2)-x.min(2)
    edge=np.hypot(*np.gradient(y))
    coarse=np.array(im.resize((8,8)).convert('L'),float)/255
    # Fraction of 16x16 tiles with at least 0.05 RMS luminance contrast.
    active=(y.reshape(12,16,12,16).std((1,3))>.05).mean()
    r.update(light=float(y.mean()),contrast=float(y.std()),chroma=float(chroma.mean()),edge=float(edge.mean()),
             coarse=float(coarse.std()),active=float(active),dark=float((y<.05).mean()),flat=int(y.std()<.025),
             bright=float((y>.95).mean()),multi=int(r['layers']>1),stack=int(r['maps']>=2),
             tiled=int(bool({'map_hyperbolic','map_wallpaper'}&set(r['ops']))),
             both=int('relief' in r['ops'] and 'map_hyperbolic' in r['ops']),
             hyperLast=int(bool(re.search(r'map_hyperbolic\(.*\)\n\d+=transform2\(@\d+\)\n\d+=art\(',r['code']))),
             digest=hashlib.sha256(im.tobytes()).hexdigest()[:20])
    return im

def summarize(a):
    n=len(a)
    z=dict(n=n)
    for k in 'score nodes depth layers maps nn light contrast chroma edge coarse active dark bright'.split():
        z[k]=float(np.median([r[k] for r in a]))
    z['shapes']=len(set(r['shape'] for r in a))
    for k in 'flat multi stack shared tiled both hyperLast'.split():
        z[k]=sum(r[k] for r in a)
    z['styles']=np.bincount([r['style'] for r in a],minlength=5).tolist()
    z['ops']=dict(Counter(k for r in a for k in r['ops']))
    return z

def run():
    groups={}
    pools={}
    paths=[0]+[s for s in (1025,1275) if s<target]
    paths+=sorted(int(f.name[5:]) for f in base.glob('blind[0-9]*') if f.name[5:].isdigit() and 1525<=int(f.name[5:])<=target)
    if target in (250,500,750,1000,1250):paths=list(range(0,target+1,250))
    if keeper:
        paths=[0]+sorted(int(f.parent.name[4:]) for f in (base/'keeper_e10_live').glob('eval*/predictions.json')
                         if f.parent.name!='eval2' and f.parent.name[4:].isdigit() and 0<int(f.parent.name[4:])<=target)
        if target>=250 and (draws(250)/'predictions.json').exists():paths.insert(1,250)
    if keeper and target==2500:paths=[s for s in paths if s!=1250]
    if floor:paths=[0,1000]+[s for s in (1250,1500,1750,3620) if s<=target]
    assert paths[-1]==target
    for step in paths:
        rows=pool(step)
        d=draws(step)
        for r in rows:
            im=measure(r,d)
            if step==target:
                (dest/(r['name']+'.webp')).write_bytes((d/(r['name']+'.webp')).read_bytes())
                r['detail']=(dest/'detail'/(r['name']+'.webp')).exists()
                if keeper:r['detail']=(dest.parent/(f'blind-floor{target}-v2' if floor else f'blind{target}-v2')/(r['digest']+'.webp')).exists()
        pools[step]=rows
        groups[str(step)]=summarize(rows)
    groups['top']=summarize(rows[:40])
    groups['bottom']=summarize(rows[-40:])
    for r in rows:del r['shape']
    # Repeat graph checks on the disjoint evaluation draws (no ballot selection).
    replica=None if floor else replicate(target)
    data=dict(step=target,groups=groups,rows=rows,replica=replica,texture=attribution(pools))
    results=root/(f'online-dual{target}' if dual else f'online-blind{target}')/'results.json'
    if keeper:
        results=draws(target)/'votes-map.json'
        if results.exists():
            labels=read(results)
            for r in rows:
                if r['name'] in labels:r['vote']=labels[r['name']]
    elif results.exists():
        votes=read(results)
        labels={}
        for v in votes:
            for key,current in zip(v['images'],v['current']):
                if current:
                    if 'tiers' in v:
                        t=v['tiers']
                        kept=any(k['image']==key and k['keep'] for k in v['keepers'])
                        label=v['reason'] or ('Kept' if kept else 'Equal' if min(t)==max(t) else 'Favorite' if t[v['images'].index(key)]==min(t) else 'Last' if t[v['images'].index(key)]==max(t) else 'Middle')
                        labels[Path(key).name]=[v['number'],label]
                        continue
                    labels[Path(key).name]=[v['number'],v['reason'] or ('Kept' if key==v['best'] and v['keep'] else 'Favorite' if key==v['best'] else 'Last' if key==v['worst'] else 'Middle')]
        for r in rows:
            if r['digest'] in labels:r['vote']=labels[r['digest']]
        # The unbiased audit uses only the first three batches, even if
        # additional batches were sampled to meet the adaptive quotas.
        plan=read(draws(target)/'plan.json')
        expected=len(set(labels)&{r['digest'] for r in rows}) if dual else sum(int(f.split('-')[1])<3 for g in plan for f in g['files'] if f.startswith(f'{target}-'))
        assert sum('vote' in r for r in rows)==expected
    (dest/'data.json').write_text(json.dumps(data,allow_nan=False))
    print('checkpoint, successful draws, unique wiring',[(s,g['n'],g['shapes']) for s,g in groups.items()])
    for k in 'score nodes depth multi shared stack tiled both hyperLast flat light contrast chroma edge active coarse dark bright nn'.split():
        print(k,*[round(g[k],4) for g in groups.values()])
    for k in ['relief','map_hyperbolic','map_wallpaper','transform','deform','glaze','applyPalette','iridescent','composite','waves','cells','gyroid','fluid','branches','reaction','shapes','artworkChannel','patternChannel','symmetry','linearRemap','bloom']:
        print(k,*[g['ops'].get(k,0) for g in groups.values()])

def replicate(step):
    for run in ([draws(step)] if dual or keeper else [base/f'fresh{step}'] if step in (250,500,750,1000,1250) else base.glob('round*/online*.*')):
        if not (run/f'batch-{step+2}.json').exists():continue
        ids=[]; scores=[]; sizes=[]
        for i in range(step,step+3):
            b=read(run/f'batch-{i}.json')
            if not (run/f'features-{i}.npz').exists():break
            z=np.load(run/f'features-{i}.npz')
            for j,k in enumerate(z['valid']):
                row=b['rows'][k]
                ids.append(b['ids'][k])
                sizes.append(row['nodes'])
                scores.append(score(z['tips'][j]))
                assert abs(scores[-1]-row['tips'])<.001
        if not ids:continue
        codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps(ids).encode()))
        assert sizes==[len(c.splitlines())-1 for c in codes]
        order=np.argsort(scores)
        tiled=np.array([bool(re.search('=map_(hyperbolic|wallpaper)\\(',c)) for c in codes])
        return [[int(tiled[ix].sum()),len(ix)] for ix in [order,order[-40:],order[:40]]]
if __name__=='__main__':run()
