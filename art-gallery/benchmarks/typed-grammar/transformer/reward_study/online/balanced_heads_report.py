"""Local results page for the paired 50/50 classifier benchmark."""
from pathlib import Path
import json,math
import numpy as np
from scipy.special import expit
from scipy.stats import rankdata

d=Path('balanced')
out=Path('../../../../../dist/graph-training/rloo/keeper-e10/balanced-heads')
out.mkdir(exist_ok=True)
labs=[np.load(p) for p in ['grammar_bench/split.npz','grammar_active/labels.npz','grammar_active2/labels.npz','grammar_active3/labels.npz']]
labels=np.concatenate([a['y'] for a in labs])
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
results=np.load('grammar_active3/results.npz')
te=results['target']
fam=np.concatenate([labs[3]['oldfam']]+[z['fam'] for z in labs[1:]])
tf=fam[tr]
va=tr[np.isin(tf,np.random.default_rng(349).permutation(np.unique(tf))[:len(np.unique(tf))//6])]
def read(f):return json.loads(Path(f).read_bytes())
old='keeper_e10_live/direct1750-3620'
arm=np.array([str(r['policy']) for r in read(old+'/plan.json')]+[['Single','Triple'][i] for i,_ in read('blind6000/key.json')])
blind=[]
for tag,folder in [('1750-3620',old),('6000','blind6000')]:
    votes=read(folder+'/votes.json')
    manifest=read(out.parent/f'live/blind-direct{tag}-v2/manifest.json')
    assert votes['viewed']==list(range(1500)) and votes['hashes']==[m['sha'] for m in manifest]
    blind.extend(int(i in votes['keepers']) for i in range(1500))
blind=np.array(blind)
B=np.load(d/'blind-results.npz')
names=dict(base='Production MoE · L-BFGS',linear='Joint linear · L-BFGS',control='MoE · Adam',spectral='MoE · logit penalty',tanh='Tanh',gaussian='Gaussian',spline='Spline',tips='TIPS linear',siglip='SigLIP linear',dino='DINOv2 linear',ensemble='Encoder ensemble',conservative='Conservative ensemble')
def metrics(y,s):
    n=y.sum()
    z=y[np.argsort(-s)]
    p=expit(s)
    return dict(ap=float(((z.cumsum()/np.arange(1,len(z)+1))*z).sum()/n),
      auc=float((rankdata(s)@y-n*(n+1)/2)/(n*(len(y)-n))),
      loss=float(np.mean(np.logaddexp(0,s)-y*s)),mean=float(p.mean()),
      missed=float(np.mean(p[y==1]<.05)),recall=float(z[:round(.1*len(z))].sum()/n),
      top=float(z[:100].mean()))
def interval(y,s,s2):
    # Paired family bootstrap for test AP. Avoid re-sorting on every resample.
    _,ix=np.unique(fam[te],return_inverse=True)
    rng=np.random.default_rng(1001)
    n=ix.max()+1
    a,b=np.argsort(-s),np.argsort(-s2)
    def ap(order,w):
        m=w[order]
        hits=y[order]*m
        return ((hits.cumsum()/m.cumsum().clip(1))*hits).sum()/hits.sum()
    delta=[]
    for i in range(1500):
        w=np.bincount(rng.integers(n,size=n),minlength=n)[ix]
        delta.append(ap(b,w)-ap(a,w))
    return np.percentile(delta,[2.5,97.5]).tolist()
def columns(b):
    data={}
    for k in list(names)[:-2]:
        f=np.load(d/f'fits/{k}-{b}.npz')
        np.testing.assert_array_equal(f['te'],te)
        np.testing.assert_array_equal(f['valid'],va)
        data[k]=np.r_[f['s'],B[f'{k}-{b}']]
        assert np.isfinite(data[k]).all()
        if not b and k=='base':
            ref=np.load('head-bench/final-base.npz')['s']
            err=abs(data[k]-np.r_[ref[:len(te)],ref[-3000:]])
            print('Production reproduction mean/max',err.mean(),err.max())
    stack=np.stack([data[k] for k in ['tips','siglip','dino']])
    data['ensemble']=stack.mean(0)
    data['conservative']=stack.mean(0)-stack.std(0)
    return data
runs=[columns(False),columns(True)]
groups={'All test':np.arange(len(te)),'Original random test':np.flatnonzero(te<12088),'Survey test':np.flatnonzero(te>=12088),'Blind RL':len(te)+np.arange(len(blind))}
groups['Unseen test families']=np.flatnonzero(results['unseen'])
for a in np.unique(arm):groups['RL '+a]=len(te)+np.flatnonzero(arm==a)
y=np.r_[labels[te],blind]
data={}
for title,ix in groups.items():
    entries=[]
    for k,name in names.items():
        s,t=[r[k][ix] for r in runs]
        natural=metrics(y[ix],s)
        raw=metrics(y[ix],t)
        adjusted=metrics(y[ix],t+math.log(2513/19212))
        row=dict(name=name,natural=natural,balanced=adjusted,raw=raw)
        if title=='All test':row['ci']=interval(y[ix],s,t)
        entries.append(row)
        if title in ('All test','Blind RL'):
            print(title,k,*[round(v,4) for m in (natural,adjusted) for v in [m['ap'],m['auc'],m['loss'],m['missed'],m['recall']]],round(raw['loss'],4),np.round(row.get('ci',[]),4))
    data[title]=dict(n=len(ix),positives=int(y[ix].sum()),entries=entries)
(out/'results.json').write_text(json.dumps(data,allow_nan=False))
