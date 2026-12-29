"""Evaluate frozen scores locally. One outcome per reviewed image, equal weight per policy."""
from pathlib import Path
from operation_groups import family
import json,hashlib,gzip,csv
import numpy as np
from scipy.special import expit
from scipy.stats import rankdata
from grammar_breadth import unit
root=Path('../../../../../dist/graph-training/rloo/keeper-e10')
out=root/'head-bench'
out.mkdir(exist_ok=True)
d=Path('head-bench')
def read(p):return json.loads(p.read_bytes())
labels=np.concatenate([np.load(p)['y'] for p in ['grammar_bench/split.npz','grammar_active/labels.npz','grammar_active2/labels.npz','grammar_active3/labels.npz']])
target=np.load('grammar_active3/results.npz')['target']
test=labels[target]
files=[Path('epoch9-node-scores/initial.gz')]+[Path(f'grammar_pilot{n}/initial/eval{j}/rows.gz') for n in (50,250) for j in range(4)]
rows=[r for path in files for r in json.load(gzip.open(path)) if 'q' in r]
ops=[r for r in read(root/'epoch9-node-scores.json')['rows'] if r['view']=='Family' and r['r']!=None]
names=[o['node'] for o in ops]
gaps=np.array([o['keeper_gap_pp'] for o in ops])
X=np.array([[k in set(map(family,r['ops'])) for k in names] for r in rows],float)
X-=X.mean(0);X/=np.linalg.norm(X,axis=0)
old=Path('keeper_e10_live/direct1750-3620')
arm=np.array([str(r['policy']) for r in read(old/'plan.json')]+[['Single','Triple'][i] for i,_ in read(Path('blind6000/key.json'))])
images=[];y=[]
for name,folder in [('1750-3620',old),('6000',Path('blind6000'))]:
 ballot='live/blind-direct'+name+'-v2'
 manifest=read(root/ballot/'manifest.json')
 votes=read(folder/'votes.json')
 assert votes['viewed']==list(range(1500)) and votes['hashes']==[m['sha'] for m in manifest]
 for i,m in enumerate(manifest):
    path=ballot+'/'+m['file']+'.webp'
    assert hashlib.sha256((root/path).read_bytes()).hexdigest()==m['sha']
    y.append(int(i in votes['keepers']));images.append(path)
y=np.array(y)
centers=np.load('grammar_sat9/reference.npz')['centers']
di=unit(np.load(d/'breadth.npz')['x'])
clusters=(di@centers.T).argmax(1)
def eff(ix):
 c=np.bincount(clusters[ix]);p=c[c>0]/len(ix)
 return np.exp(-p@np.log(p))
def metrics(y,s):
 z=y[np.argsort(-s)]
 n=y.sum()
 return dict(n=len(z),positive=int(n),ap=float(((z.cumsum()/np.arange(1,len(z)+1))*z).sum()/n),
    auc=float((rankdata(s)@y-n*(n+1)/2)/(n*(len(y)-n))),loss=float(np.mean(np.logaddexp(0,s)-y*s)))
def weights(n,k):
 w=np.zeros(n);w[0]=k/n
 for j in range(1,n-k+1):w[j]=w[j-1]*(n-j-k+1)/(n-j)
 assert np.isclose(w.sum(),1)
 return w
def load(name):return np.load(d/f'final-{name}.npz')['s'].astype(float)
enc=np.stack([load(k) for k in ['tips','siglip','dino']])
scores={k:load(k) for k in ['base','spectral','tanh','gaussian','spline']}
scores.update(ensemble=enc.mean(0),conservative=enc.mean(0)-enc.std(0),control=load('control'),tips=enc[0],siglip=enc[1],dino=enc[2])
models={}
offset=len(test)+len(rows)
np.testing.assert_allclose(expit(scores['base'][len(test):offset]),[r['q'] for r in rows],atol=.001)
arms=['1750','3620','Single','Triple']
sizes=[1,2,4,8,16,32,64,128]
for name,s in scores.items():
 assert len(s)==offset+len(y) and np.isfinite(s).all()
 q=expit(s[len(test):offset])
 r=X.T@(q-q.mean())/np.linalg.norm(q-q.mean())
 pred=s[offset:]
 info=dict(full=metrics(test,s[:len(test)]),random=metrics(test[target<12088],s[:len(test)][target<12088]),corr=np.corrcoef(r,gaps)[0,1],breadth=eff(np.argsort(-q)[:100]),ops=r.tolist(),arms={})
 for a in arms:
    ix=np.flatnonzero(arm==a)
    assert len(ix)==750
    order=ix[np.argsort(-pred[ix])]
    top=order[:50];z=y[order]
    c=clusters[len(rows)+order]
    curve=[]
    for k in sizes:
        w=weights(len(z),k)
        p=np.bincount(c,weights=w);p=p[p>0]
        curve.append([w@z,np.exp(-p@np.log(p))])
    info['arms'][a]=dict(**metrics(y[ix],pred[ix]),curve=curve,kept=int(y[top].sum()),score=expit(pred[top]).mean(),breadth=eff(len(rows)+top),top=[[images[j],int(y[j]),float(expit(pred[j]))] for j in top])
 models[name]=info
 print(name,*[round(info[m]['ap'],4) for m in ['full','random']],*[round(v['ap'],3) for v in info['arms'].values()],*[round(np.mean([v['curve'][j][0] for v in info['arms'].values()]),3) for j in (4,6,7)],sum(v['kept'] for v in info['arms'].values()),round(info['corr'],3))
# Paired bootstrap, resampling within each fixed checkpoint. Same draws for every head.
rng=np.random.default_rng(2109)
for a in arms:
 ix=np.flatnonzero(arm==a)
 samples=rng.choice(ix,(1500,len(ix)),replace=True)
 for name,s in scores.items():
    ids=np.take_along_axis(samples,np.argsort(-s[offset:][samples],axis=1),axis=1)
    z=y[ids]
    models[name]['arms'][a]['boot']=np.stack([((z.cumsum(1)/np.arange(1,len(ix)+1))*z).sum(1)/z.sum(1),z@weights(750,64)])
for name,info in models.items():
 for group,subset in [('all',arms),('recent',arms[2:]),('old',arms[:2])]:
    diff=np.mean([info['arms'][a]['boot']-models['base']['arms'][a]['boot'] for a in subset],0)
    info[group]=np.quantile(diff,[.025,.975],axis=1).T.tolist()
for info in models.values():
 for v in info['arms'].values():del v['boot']
(out/'results.json').write_text(json.dumps(dict(models=models,arms=arms,sizes=sizes,names=names,gaps=gaps.tolist()),allow_nan=False))
with (out/'results.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['head','checkpoint','average_precision','auc','log_loss','top50_kept','top50_mean_prediction','top50_effective_clusters']+[f'best_{k}' for k in sizes])
 for k,info in models.items():
    for a,v in info['arms'].items():w.writerow([k,a,v['ap'],v['auc'],v['loss'],v['kept'],v['score'],v['breadth']]+[u[0] for u in v['curve']])
