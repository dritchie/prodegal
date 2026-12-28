"""Copy operation_groups.py alongside this script and run with --corpus from training/mixture-v1 on Kalachakra, then locally from online/."""
import sys,json,gzip
from pathlib import Path
from collections import Counter
import numpy as np

from operation_groups import family

def corpus():
    vocab=json.load(open('schema.json'))['vocab']
    ix=np.array(json.load(open('index.json')))
    tokens=np.memmap('short.bin','<i4','r')
    assert len(ix)==1000000 and (ix[:,0]==0).sum()==990000
    assert len(tokens)==ix[:,5].sum() and (tokens[ix[:,4]]==1).all()
    lookup=np.array([k.startswith('op/') for k in vocab])
    groups=sorted({family(k[3:]) for k in vocab if k.startswith('op/')})
    names=vocab+['group/'+k for k in groups]
    gi=np.array([len(vocab)+groups.index(family(k[3:])) if k.startswith('op/') else 0 for k in vocab])
    counts=np.zeros((3,len(names)),dtype=np.int64)
    for start in range(0,len(ix),10000):
        part=ix[start:start+10000]
        block=tokens[part[0,4]:part[-1,4]+part[-1,5]]
        pos=np.flatnonzero(lookup[block])
        rows=np.searchsorted(part[:,4]-part[0,4],pos,side='right')-1
        for ids in [block[pos],gi[block[pos]]]:
            counts[2]+=np.bincount(ids,minlength=len(names))
            keys=np.unique(rows*len(names)+ids)
            counts[0]+=np.bincount(keys%len(names),minlength=len(names))
            keys=keys[part[keys//len(names),0]==0]
            counts[1]+=np.bincount(keys%len(names),minlength=len(names))
    print(json.dumps({k:counts[:,i].tolist() for i,k in enumerate(names) if k.startswith(('op/','group/'))}))

if '--corpus' in sys.argv:corpus();sys.exit()
db=json.load(open('grammar-frequencies.json'))
def sample(root):
    rows=[r for f in sorted(Path(root).glob('eval*/rows.gz')) for r in json.load(gzip.open(f))]
    assert len(rows)==512
    return [r['ops'] for r in rows if 'q' in r]
a=sample('grammar_pilot250/initial')
b=sample('grammar_pilot50/initial')
assert a!=b
def summary(rows):
    count=Counter();total=Counter()
    for ops in rows:
        keys=['op/'+k for k in ops]+['group/'+family(k) for k in ops]
        assert set(keys)<=db.keys()
        count.update(set(keys));total.update(keys)
    return {k:[count[k],total[k]] for k in db}
x,y=summary(a),summary(b)
for part in ['op/','group/']:
    keys=[k for k in db if k.startswith(part)]
    diff=lambda k:(x[k][0]+y[k][0])/(len(a)+len(b))-db[k][0]/1e6
    for k in sorted(keys,key=lambda k:-abs(diff(k)))[:10]:
        print(k,db[k][0]/1e4,x[k][0],y[k][0],round(diff(k)*100,2))
print(len(a),len(b),np.mean(list(map(len,a+b))))
for k in db:
    if 'kelvin' in k or 'iridescent' in k:print(k,db[k],x[k],y[k])
dest=Path('../../../../../dist/graph-training/rloo/keeper-e10/grammar-frequencies.json')
dest.write_text(json.dumps(dict(db=db,x=x,y=y,n=len(a),m=len(b))))
