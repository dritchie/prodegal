"""Build the independent keeper ballot from unused policy-1250 draws."""
import json,sys,hashlib,shutil
import numpy as np
import corrective as c
from corrective import base,root,read
from PIL import Image
from itertools import combinations
import full_features as ff
d=base/'allkeep1250'
out=root/'online-allkeep1250'
def write(name,data):(d/name).write_text(json.dumps(data,allow_nan=False))
def stage():
    assert not (out/'groups.json').exists()
    sig,x,meta,labels=c.collect()
    rng=np.random.default_rng(125040)
    w=c.trained(read(c.d/'reserved.json'))
    batch=[]
    for label in range(5):
        ids=rng.permutation(np.flatnonzero(labels==label))
        for kind,part in [('random',ids[:11]),('pool',ids[11:41]),('high',sorted(ids[41:],key=lambda j:-x[j]@w)[:17])]:
            batch.extend(dict(meta[j],kind=kind,style=label) for j in part)
    write('batch.json',batch)
    c.d=d
    c.render(batch,'native')
def encode():
    f=d/'native'
    keys=np.load(f/'full_features.npz')['keys']
    ff.extract(f,d/'renders',keys,'SigLIP2')

def heads():
    from rank_solver import solve
    z=np.load(base/'spatial1250/split.npz')
    a,b=z['g'].transpose(2,0,1)
    anchors=read(c.d/'anchors.json')
    reserved=read(c.d/'reserved.json')
    hist=np.stack([z['x'],np.load(base/'spatial1250/pooled.npy')]).astype(float)
    def fit(x,m):
        return solve((x[a[m]]-x[b[m]]).reshape(-1,768),z['y'][m].ravel(),z['w'][m].ravel(),np.full(768,.125))
    w=np.stack([fit(x,z['ok']) for x in hist])
    for name,x,u in zip(['TIPS','SigLIP2'],hist,w):
        assert np.allclose(x@u,np.load(base/f'joint1250/{name}-rank-0.npz')['scores'],atol=.001)
    # Hold out the anchor's entire history when identifying overlooked keepers.
    for anchor in anchors:
        family=anchor['group']
        u=w if family in reserved else np.stack([fit(x,z['ok']&(z['family']!=family)) for x in hist])
        anchor['score']=float((hist[:,anchor['slot']]*u).sum(1).mean())
        anchor['weights']=u
    return w,anchors

class Refill(Exception):
    def __init__(self,style,kind):
        self.style,self.kind=style,kind
        super().__init__(style,kind)

def select(directory=d,models=None):
    d=directory
    def write(name,data):(d/name).write_text(json.dumps(data,allow_nan=False))
    w,anchors=heads() if models is None else models
    t,s=[np.load(d/'native'/f) for f in ('full_features.npz','sig.npz')]
    for k in ['keys','hashes']:assert np.array_equal(t[k],s[k])
    rows={r['key']:r for r in read(d/'batch.json')}
    keys=t['keys']
    x=np.stack([t['x'],s['x']]).astype(float)
    scores=np.einsum('bnd,bd->nb',x,w)
    labels=np.array([rows[k]['style'] for k in keys])
    random=np.array([rows[k]['kind']=='random' for k in keys])
    plans=[]
    def item(i):
        return dict(key=str(keys[i]),scores=scores[i].tolist(),index=int(i))
    for l in range(5):
        # Keep random draws independent of either aesthetic score.
        ids=np.flatnonzero((labels==l)&random)
        if len(ids)<8:raise Refill(l,'random')
        for part in (ids[:4],ids[4:8]):
            plans.append(dict(style=l,kind='random',items=list(map(item,part))))
        pool=np.flatnonzero((labels==l)&~random)
        choices=[]
        for j,a in enumerate(anchors):
            if a['style']!=l:continue
            pred=np.einsum('bnd,bd->n',x,a['weights'])/2
            choices.append((float(np.mean(pred[pool]<a['score'])),a['score'],j,pred))
        used=set()
        choices=sorted(choices)
        if models is not None:
            unique={}
            for option in choices:
                unique.setdefault(anchors[option[2]]['group'],option)
            choices=list(unique.values())[:3][::-1]
        for pct,score,j,pred in choices[:3]:
            a=anchors[j]
            ids=[i for i in pool[np.argsort(-pred[pool])] if i not in used][:3]
            if len(ids)<3 or min(pred[ids])<=score:raise Refill(l,'high')
            used.update(ids)
            items=[dict(key=a['key'].split('/')[-1],anchor=j)]+[dict(item(i),gap=float(pred[i]-score)) for i in ids]
            plans.append(dict(style=l,kind='keeper',family=a['group'],percentile=pct,items=items))
        # Pair opposing rank reversals in the same style.
        pool=np.array([i for i in pool if i not in used])
        if len(pool)<12:raise Refill(l,'pool')
        if len(pool)>48:
            # Bound the four-way search while retaining both disagreement directions.
            ranks=scores[pool].argsort(0).argsort(0)
            order=np.argsort(ranks[:,0]-ranks[:,1])
            pool=pool[np.r_[order[:24],order[-24:]]]
        rank=scores[pool].argsort(0).argsort(0)
        delta=rank[:,None,:]-rank[None,:,:]
        reversal=delta[:,:,0]*delta[:,:,1]<0
        # Prefer clear reversals, with both heads separating the pair.
        strength=reversal*(1+np.abs(delta).min(2)/len(pool))
        options=np.array(list(combinations(range(len(pool)),4)))
        merit=sum(strength[options[:,i],options[:,j]] for i,j in combinations(range(4),2))
        for _ in range(3):
            chosen=options[merit.argmax()]
            ids=pool[chosen]
            pairs=int(reversal[np.ix_(chosen,chosen)].sum()//2)
            if pairs<1 or merit.max()<0:raise Refill(l,'pool')
            plans.append(dict(style=l,kind='disagreement',reversals=pairs,items=list(map(item,ids))))
            merit[np.isin(options,chosen).any(1)]=-1
    rng=np.random.default_rng(341250)
    rng.shuffle(plans)
    for p in plans:rng.shuffle(p['items'])
    assert len(plans)==40 and len({r['key'] for p in plans for r in p['items']})==160
    for kind in ['keeper','disagreement','random']:
        subset=[p for p in plans if p['kind']==kind]
        print(kind,len(subset),[round(p.get('percentile',p.get('reversals',0)),2) for p in subset])
    if models is not None:
        write('plan.json',plans)
        return
    # Lock evaluation before votes. Exclude every earlier relative of a held keeper.
    held={i for i,p in enumerate(plans) if p.get('family') in read(c.d/'reserved.json')}
    for l in range(5):
        for kind in ('keeper','disagreement','random'):
            ids=[i for i,p in enumerate(plans) if p['style']==l and p['kind']==kind]
            if not held.intersection(ids):held.add(int(rng.choice(ids)))
    for i,p in enumerate(plans):p['reserved']=i in held
    write('reserved.json',sorted(set(read(c.d/'reserved.json'))|{plans[i]['family'] for i in held if 'family' in plans[i]}))
    write('plan.json',plans)

def publish(d=d,out=out,anchors=None):
    def write(name,data):(d/name).write_text(json.dumps(data,allow_nan=False))
    plans=read(d/'plan.json')
    if anchors is None:anchors=read(c.d/'anchors.json')
    training=np.load(d/'training.npz')['x'] if (d/'training.npz').exists() else None
    t,s=[np.load(d/'native'/f) for f in ('full_features.npz','sig.npz')]
    z=np.load(base/'spatial1250/split.npz')
    sig=np.load(base/'spatial1250/pooled.npy')
    dest=out/'detail'
    dest.mkdir(parents=True,exist_ok=True)
    manifest=[];keys=[];hashes=[];tips=[];means=[]
    seen={k.split('/')[-1] for f in root.glob('online-*/groups.json') if f.parent!=out for g in read(f) for k in g['images']}
    for j,p in enumerate(plans):
        for r in p['items']:
            key=r['key']
            if 'anchor' in r:
                a=anchors[r['anchor']]
                assert a['group']==p['family'] and a['style']==p['style']
                path=root/(a['key'].replace('/','/detail/')+'.webp')
                digest=a['digest']
                if training is None:tx,sx=z['x'][a['slot']],sig[a['slot']]
                else:tx,sx=np.split(training[a['slot']]*np.sqrt(2),2)
            else:
                i=r['index']
                assert key==t['keys'][i]==s['keys'][i] and key not in seen
                path=d/'renders'/(key+'.webp')
                digest=t['hashes'][i]
                tx,sx=t['x'][i],s['x'][i]
            assert hashlib.sha256(path.read_bytes()).hexdigest()==digest
            with Image.open(path) as im:
                im.load()
                assert im.size==(900,900)
            shutil.copyfile(path,dest/(key+'.webp'))
            keys.append(key);hashes.append(str(digest));tips.append(tx);means.append(sx)
        manifest.append(dict(images=[out.name+'/'+k for k in keys[-4:]],family=f'{d.name}-{j+1}',askKeep=True,keeperScope='all',prompt=False,detail=True,resolution=900,detailHashes=hashes[-4:],ranking='tiers'))
    assert len(set(keys))==len(set(hashes))==160
    np.savez(d/'full_features.npz',keys=keys,hashes=hashes,x=tips,sig=means)
    write('groups.json',manifest)
    shutil.copyfile(d/'groups.json',out/'groups.json')

if __name__=='__main__':
    for step in (stage,encode,select,publish):
        if step.__name__ in sys.argv:step()
