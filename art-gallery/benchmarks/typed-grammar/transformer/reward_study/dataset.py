"""Read the two exports locally. Only independent draws enter model comparisons."""
import json,random,os,zipfile
from pathlib import Path
import numpy as np
here=Path(__file__).resolve().parent
root=here.parents[3]/'dist/graph-training/rloo'
work=Path(os.environ['REWARD_WORK'])
folder=Path(os.environ.get('VOTES',Path.home()/'Downloads'))
def read(p):return json.loads(p.read_text())
rows=[]
for version,n in [(2,100),(3,60)]:
    source=read(folder/f'artwork-review-v{version}-{n}.json')
    assert source['study']==f'prodegal-best-worst-v{version}'
    manifest=read(root/f'study-v{version}.json')
    assert len(source['votes'])==len(manifest)==n
    for g,r in zip(manifest,source['votes']):
        expected=[('study03/' if version==3 else '')+k for k in g['images']]
        assert expected==r['images'] and g['split']==r['split']
        if not r['reason']:assert r['best']!=r['worst'] and {r['best'],r['worst']}<=set(expected)
        if r['split']!='repeat':rows.append(dict(r,kind=g['kind'],version=version))
rng=random.Random(31)
blind=[r for r in rows if r['split']=='test']
rng.shuffle(blind)
blind=[dict(r,images=rng.sample(r['images'],4)) for r in blind]
ind=[r for r in rows if r['kind']!='variant']
train=[r for r in ind if r['split']=='train' and not r['reason']]
test=[r for r in ind if r['split']=='test' and not r['reason']]
keys=sorted(k for r in ind for k in r['images'])
assert len(set(keys))==len(keys)
def pairs(r):
    a,d=r['best'],r['worst']
    b,c=[k for k in r['images'] if k not in (a,d)]
    return [(a,b),(a,c),(a,d),(b,d),(c,d)]
def indices(rows):
    return [[keys.index(k) for k in r['images']] for r in rows]
def pairidx(rows):
    return [[keys.index(a),keys.index(b)] for r in rows for a,b in pairs(r)]
# Folds contain whole groups and are fixed before any fitting.
order=np.random.default_rng(124).permutation(len(train))
folds=[[train[j] for j in order[i::5]] for i in range(5)]
fits=[train]+[[r for r in train if r not in f] for f in folds]
if __name__=='__main__':
    print(len(train),len(test),len(keys))
    assert [r['images'] for r in blind]==[r['images'] for r in read(work/'truth.json')]
    with zipfile.ZipFile(work/'input.zip','w') as z:
        z.writestr('fit',json.dumps([pairidx(t) for t in fits]))
        for i,k in enumerate(keys):z.write(root/(k+'.webp'),str(i))
