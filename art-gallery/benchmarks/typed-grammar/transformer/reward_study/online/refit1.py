from fit import *
from collections import Counter
read=lambda p:json.loads(p.read_text())
root=Path('../../../../dist/graph-training/rloo')
round_no=int(sys.argv[1]) if len(sys.argv)>1 else 1
rid=f'{round_no:02}'
run=Path(f'online/round{round_no}')
previous=Path(f'online/round{round_no-1}')
v=read(Path.home()/f'Downloads/artwork-round-{rid}-40.json')
assert v['study']==f'prodegal-online-round-{rid}'
schema=read(root/f'online-{rid}/groups.json')
plan=read(run/'plan.json')
assert len(v['votes'])==len(plan)==len(schema)==40
for i,(r,g,h) in enumerate(zip(v['votes'],schema,plan)):
    assert r['family']==g['family'] and g['images']==r['images']
    if g.get('detail'):
        for key,digest in zip(g['images'],g['detailHashes'],strict=True):
            f=root/Path(key).parent/'detail'/(Path(key).name+'.webp')
            assert hashlib.sha256(f.read_bytes()).hexdigest()==digest
    for k,name in zip(g['images'],h['files'],strict=True):
        f=run/(name+'.webp')
        assert f.read_bytes()==(root/(k+'.webp')).read_bytes()
        assert k==f'online-{rid}/'+hashlib.sha256(Image.open(f).convert('RGB').tobytes()).hexdigest()[:20]
# Reuse identical voting schema
import fit as base
def parse1():
    prev=base.manifest
    try:
        base.manifest=schema
        return parse(dict(v,study='prodegal-online-round-00'))
    finally:base.manifest=prev
groups,keep=parse1()
old=np.load(previous/'head.npz')
x=np.load(run/'features.npy')
y=x@old['weight']
assert np.allclose(y,np.array([g['score'] for g in plan]).ravel())
print(Counter((r['reason'],r['keep']) for r in v['votes']))
for kind in ['checkpoint','random','high','uncertain']:
    which=[i for i,g in enumerate(plan) if g['kind']==kind]
    subset=[e for e in groups if e[0,0]//4 in which]
    print(kind,len(which),len(subset),sum(v for i,v in keep if i//4 in which),Counter(v['votes'][i]['reason'] for i in which))
    if subset:
        a,b=np.array(subset).reshape(-1,2).T
        print('correct',sum(y[a]>y[b]),len(a))
    if kind=='checkpoint':
        current=np.array([p['current'] for p in plan]).ravel()
        print('best/last',Counter((bool(current[e[0,0]]),bool(current[e[0,1]])) for e in subset))
        print('cross',sum(current[a]&~current[b]),sum(current[b]&~current[a]))
        print('kept',[bool(current[i]) for i,vv in keep if vv and i//4 in which])
a,b=groups.reshape(-1,2).T
print('all',sum(y[a]>y[b]),len(a),'favorites',sum(y[e[0,0]]==y[e[0,0]//4*4:e[0,0]//4*4+4].max() for e in groups))
X=np.vstack([features() if round_no==1 else np.load(previous/'train.npy'),x])
G=np.concatenate([old['groups'],groups+160*round_no])
w=fit(X,G)
hits=[]
for f in np.array_split(np.random.default_rng(742).permutation(len(G)),5):
    z=X@fit(X,np.delete(G,f,axis=0))
    a,b=G[f].reshape(-1,2).T
    hits.extend(z[a]>z[b])
print('CV',sum(hits),len(hits))
np.savez(run/'head.npz',groups=G,weight=w)
np.save(run/'train.npy',X)
public=[]
for g,r in zip(plan,v['votes']):
    rank=(-np.array(g['score'])).argsort().argsort()+1
    public.append(dict(detail=schema[len(public)].get('detail',False),number=r['group'],kind=g['kind'],style=g['style'],current=g['current'],predicted=rank.tolist(),
        images=r['images'],reason=r['reason'],best=r['best'],worst=r['worst'],keep=r['keep']))
(root/f'online-{rid}/results.json').write_text(json.dumps(public))
