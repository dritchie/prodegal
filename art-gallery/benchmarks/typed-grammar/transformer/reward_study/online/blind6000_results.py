"""Audit the frozen step-6000 comparison. Run from online/."""
import json,hashlib,gzip,sys
from pathlib import Path
from collections import Counter
from PIL import Image
import numpy as np
from scipy.stats import fisher_exact
from operation_groups import family
d=Path('blind6000')
out=Path('../../../../../dist/graph-training/rloo/keeper-e10/live/blind-direct6000-v2')
def read(p):return json.loads(p.read_bytes())
manifest=read(out/'manifest.json')
key=read(d/'key.json')
votes=read(Path(sys.argv[1]))
assert votes['study']=='keeper-blind-direct6000-v2'
assert len(manifest)==len(key)==len(set(map(tuple,key)))==1500
assert Counter(a for a,j in key)=={0:750,1:750}
assert votes['viewed']==list(range(1500))
keep=set(votes['keepers'])
assert len(keep)==len(votes['keepers']) and keep<=set(votes['viewed'])
blocks={}
rows=[]
for i,(m,(arm,j)) in enumerate(zip(manifest,key)):
    assert m['id']==i and m['file']==hashlib.sha256(f'blind6000-{arm}-{j}'.encode()).hexdigest()[:24]
    path=out/(m['file']+'.webp')
    assert hashlib.sha256(path.read_bytes()).hexdigest()==m['sha']==votes['hashes'][i]
    with Image.open(path) as im:assert im.size==(900,900)
    k=(j//64,arm)
    if k not in blocks:blocks[k]=json.load(gzip.open(d/f'{k[0]}-{arm}.gz'))
    ops=blocks[k][j%64]['ops']
    rows.append(dict(id=i,arm=arm,keep=i in keep,nodes=len(ops),ops=sorted(set(map(family,ops)))))
a=np.array([r['arm'] for r in rows])
y=np.array([r['keep'] for r in rows])
counts=[sum(y[a==i]) for i in range(2)]
print('verified',counts, fisher_exact([[x,750-x] for x in counts]))
(d/'votes.json').write_text(json.dumps(votes))
def interval(n):
    p=n/750
    z=1.95996398454
    return (p+z*z/1500+np.array([-1,1])*z*np.sqrt((p*(1-p)+z*z/3000)/750))/(1+z*z/750)
p,q=np.array(counts)/750
lo,hi=interval(counts[0]);l,h=interval(counts[1])
ci=[q-p-np.hypot(q-l,hi-p),q-p+np.hypot(h-q,p-lo)]
print('CI',ci)
for op in 'curl displace relief dihedral fold fbm hybrid'.split():
    x=np.array([op in r['ops'] for r in rows])
    print(op,[(int(sum(x[m])),int(sum(y[m&x])),round(y[m&x].mean()*100,1),round(y[m&~x].mean()*100,1)) for m in (a==0,a==1)])
for arm in (0,1):
    print('halves', [sum(y[(a==arm)&(np.arange(len(a))//750==i)]) for i in range(2)])
    print('nodes',np.mean([r['nodes'] for r in rows if r['arm']==arm and r['keep']]))
from scipy.stats import rankdata
data=np.load(d/'results.npz')
x=data['x'].astype(float)
x/=np.linalg.norm(x,axis=1,keepdims=True)
score=data['q']
assert np.isfinite(score).all()
sim=x@x.T
np.fill_diagonal(sim,-np.inf)
def near(ix):return sim[np.ix_(ix,ix)].max(1).mean()
rng=np.random.default_rng(6000)
for arm in (0,1):
    ix=np.where(a==arm)[0]
    kept=ix[y[ix]]
    ranks=rankdata(score[ix])
    n=len(kept)
    auc=(ranks[y[ix]].sum()-n*(n+1)/2)/(n*(750-n))
    top=ix[np.argsort(-score[ix])[:75]]
    print(arm,'mean score, AUC, top75 predicted, kept, keepers below 5%, near all, kept, equalized',score[ix].mean(),auc,score[top].mean(),y[top].sum(),sum(score[kept]<.05),near(ix),near(kept),np.mean([near(rng.choice(kept,94,replace=False)) for _ in range(500)]))
    for i in ix:
        other=kept[kept!=i]
        k=other[sim[i,other].argmax()]
        rows[i].update(q=float(score[i]),closest=int(k),similarity=float(sim[i,k]))
for k in ['curl','relief','displace']:
    m=np.array([k in r['ops'] for r in rows])
    print(k,[(round(score[g].mean(),3),round(y[g].mean(),3)) for g in (m,~m)])
print('outside curl',[(sum(r['keep'] and 'curl' not in r['ops'] and r['arm']==arm for r in rows)) for arm in [0,1]])
(out/'results.json').write_text(json.dumps(dict(rows=rows,ci=ci),allow_nan=False))
for arm in (0,1):
    ix=np.where((a==arm)&y)[0]
    print('pairwise cosine',arm,sim[np.ix_(ix,ix)][np.triu_indices(len(ix),1)].mean())
    for op in ['curl','relief']:
        m=np.array([op in row['ops'] for row in rows])
        print(op,'predicted vs actual',[(round(score[b].mean(),3),round(y[b].mean(),3)) for b in ((a==arm)&m,(a==arm)&~m)])
print('quota, low predictions')
for l,h in [(0,.05),(.05,.25),(.25,.5),(.5,.75),(.75,1.01)]:
    m=(score>=l)&(score<h)
    print(l,m.sum(),y[m].sum(),score[m].mean(),y[m].mean())
# Permute run labels among selected images with fixed original sample sizes.
def difference(ids):
    return near(ids[104:])-near(ids[:104])
ids=np.r_[np.where((a==0)&y)[0],np.where((a==1)&y)[0]]
null=np.array([difference(rng.permutation(ids)) for _ in range(4000)])
print('NN difference and permutation p',difference(ids),min(1,2*min((1+(null<=difference(ids)).sum())/4001,(1+(null>=difference(ids)).sum())/4001)))
from PIL import ImageDraw
sheet=Image.new('RGB',(800,400))
for arm in (0,1):
    for group,ix in enumerate([np.where((a==arm)&y)[0],np.where((a==arm)&~y)[0]]):
        for col,i in enumerate(sorted(ix,key=lambda j:score[j],reverse=bool(group))[:8]):
            with Image.open(out/(manifest[i]['file']+'.webp')) as im:
                sheet.paste(im.resize((98,98)),(100*col,100*(arm*2+group)))
sheet.save(d/'disagreements.jpg')
