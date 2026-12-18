"""Freeze the visually selected sets and verify independence and assignment."""
from study_pool import pool,root,variants,read
from study_match import ids,style,s,x,z,seed
import json,hashlib,random,collections
import numpy as np
from pathlib import Path

rng=random.Random(2801)
groups=[]
out=root/'study02'
out.mkdir(exist_ok=True)
sources=read(pool/'sources.json')
metadata={}
families={}
selected=[]
for i,g in enumerate(read(Path(__file__).with_name('study_selection.json'))):
    keys=g['ids']
    idx=[ids.index(k) for k in keys]
    assert all(style[j]==g['style'] for j in idx)
    if g['mode']=='matched':assert np.ptp(s[idx])<=2.5
    elif np.ptp(s[idx])<=2.5:print('narrow',i,np.ptp(s[idx]))
    assert len(set(seed(k) for k in keys))==4
    selected.extend(idx)
    family='set'+str(i)
    families[family]=set(seed(k) for k in keys)
    for k,j in zip(keys,idx):
        (out/(k+'.webp')).write_bytes(z.read(k))
        if k.startswith('gallery'):
            (out/(k+'.json')).write_bytes((pool/(k+'.json')).read_bytes())
        metadata[k]=dict(source=sources[k],score=s[j],style=int(style[j]))
    groups.append(dict(family=family,kind=g['mode'],images=['study02/'+k for k in keys]))
assert len(set(selected))==280
assert np.triu(x[selected]@x[selected].T,1).max()<.98
for name in variants:
    source=read(root/f'studies/{name}.json')['source']
    if isinstance(source,int):key=name
    elif source.startswith('graph-training'):key='rl'+Path(source).stem
    elif source.startswith('type-only'):key='grammar'+Path(source).stem
    else:key=Path(source).stem
    families[name]={seed(key)}
    groups.append(dict(family=name,kind='variant',images=[f'studies/{name}-{i}' for i in range(4)]))
assert len({hashlib.sha256((root/(file+'.webp')).read_bytes()).digest() for g in groups for file in g['images']})==360
freq=collections.Counter(k for fam in families.values() for k in fam)
for kind,n in [('style',9),('matched',7),('variant',4)]:
    candidates=[g for g in groups if g['kind']==kind and all(freq[k]==1 for k in families[g['family']])]
    for g in rng.sample(candidates,n):g['split']='test'
for g in groups:
    g.setdefault('split','train')
    rng.shuffle(g['images'])
rng.shuffle(groups)
# Keep the mix visible even for shorter sessions.
ordered=[]
for block in range(10):
    batch=[]
    for kind,n in [('style',4),('matched',3),('variant',2)]:
        for g in [v for v in groups if v['kind']==kind][:n]:
            batch.append(g)
            groups.remove(g)
    rng.shuffle(batch)
    ordered.extend(batch)
assert not groups
for g in rng.sample([g for g in ordered[:45] if g['split']=='train'],10):
    a=g['images']
    j=rng.randint(1,3)
    ordered.insert(rng.randint(65,len(ordered)),dict(g,split='repeat',images=a[j:]+a[:j]))
print(collections.Counter((g['kind'],g['split']) for g in ordered))
print('First',ordered[0])
(out/'metadata.json').write_text(json.dumps(metadata,indent=2))
(root/'study-v2.json').write_text(json.dumps(ordered,indent=2)+'\n')
