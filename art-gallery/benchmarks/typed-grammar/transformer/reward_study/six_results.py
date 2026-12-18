from probes import *
from compare import style
from collections import Counter
import hashlib
from PIL import Image
raw6=read(folder/'artwork-review-v6-150.json')
votes=raw6['votes']
six=read(d/'six.json')
manifest=read(root/'study-v6.json')
assert raw6['study']=='prodegal-best-worst-v6' and len(votes)==len(six)==len(manifest)==150
mapping={}
first={}
repeat=[]
for i,(r,g,h) in enumerate(zip(votes,six,manifest),1):
    assert r['family']==h['family']==f'six-{i}' and r['group']==i and r['images']==h['images']
    for k,item in zip(r['images'],g['rows'],strict=True):
        assert mapping.setdefault(k,item['id'])==item['id']
        img=Image.open(root/(k+'.webp')).convert('RGB')
        assert hashlib.sha256(img.tobytes()).hexdigest()[:16]==k.split('/')[-1]
    if r['reason']:
        assert r['reason'] in ('equal','reject') and r['best']==r['worst']==None
    else: assert r['best']!=r['worst'] and {r['best'],r['worst']}<=set(r['images'])
    r.update(kind=g['kind'],style=g['style'],split=g['split'])
    if g['split']=='repeat':
        orig=first[g['uid']]
        assert set(orig['images'])==set(r['images'])
        repeat.append((orig,r))
    else:
        assert g['uid'] not in first
        first[g['uid']]=r
assert len(mapping)==len(set(mapping.values()))==540 and len(repeat)==15
assert sorted(mapping)==labels[len(keys):]
keys[:]=labels
def subset(split,reason):
    return [r for r in first.values() if r['split']==split and r['reason']==reason]
tr6,te6=[subset(s,None) for s in ['train','test']]
nr6,ne6=[subset(s,'reject') for s in ['train','test']]
frozen=read(d/'blind6.json')
scores={}
for name,bykey in frozen.items():
    assert set(bykey)==set(mapping)
    y=np.array([bykey.get(k,0) for k in keys])
    h=metrics(te6,y)
    scores[name]=[round(h[:,0].sum()*5),int(h[:,2].sum()),int(h[:,3].sum()),auc(y,te6,ne6),round(metrics(tr6+te6,y)[:,0].sum()*5)]
def consistency(u,v):
    if u['reason'] or v['reason']:return None
    return [len(set(pairs(u))&set(pairs(v))),len(set(pairs(u))&{(j,i) for i,j in pairs(v)})]
if __name__=='__main__':
    print(scores)
    print(Counter((u['reason'],v['reason']) for u,v in repeat))
    print([(u['group'],v['group'],u['best']==v['best'],u['worst']==v['worst'],consistency(u,v)) for u,v in repeat if consistency(u,v)])
    for dim in ['kind','style']:
        print(Counter((r[dim],r['reason']) for r in first.values()))
