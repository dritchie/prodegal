"""Compare matched, native-size CUDA renders to the frozen step-750 blind ballot."""
from keeper_versions import d,out,scores,sigmoid,evaluate,read,save
from pathlib import Path
import numpy as np
root=d/'resolution'
base=d/'eval750'
a=np.load(base/'version-scores.npz')
v=read(base/'votes.json')
plan=read(base/'predictions.json')
assert list(a['hashes'])==v['hashes']==[r['sha'] for r in plan]
n=len(plan)
policy=np.array([r['policy'] for r in plan])
y=np.isin(np.arange(n),v['keepers']).astype(float)
time0=np.mean([m['seconds'] for m in read(out/'rl1000.json')['rows'][500:750]])
sizes=[192,224,256,320,384,448]
native=a['native']
timing={}
pred={}
for size in sizes:
    files=[root/f'size-{size}-{i}.npz' for i in range(0,n,128)]
    if not all(f.exists() for f in files):continue
    data=[np.load(f) for f in files]
    ix=np.concatenate([z['ix'] for z in data])
    x=np.vstack([z['x'] for z in data]).astype(float)
    assert len(ix)==len(set(ix)) and np.isfinite(x).all()
    p=scores(x,750)
    assert list(p)==list(a['names'])
    s=np.full_like(native,np.nan)
    s[:,ix]=np.stack(list(p.values()))
    if size==192:
        print('matching pixels',sum(int(z['same']) for z in data),'score drift',np.max(abs(sigmoid(s[:,ix])-sigmoid(a['rollout'][:,ix]))))
    pred[size]=s
    render=sum(float(z['render']) for z in data)
    enc=sum(float(z['encode']) for z in data)
    timing[size]=dict(count=len(ix),render=render*128/n,encode=enc*128/n,rate=len(ix)/(render+enc))
    t=timing[size]
    t['seconds']=float(time0+t['render']+t['encode']-timing[192]['render']-timing[192]['encode'])
    t['hours']=t['seconds']*500/3600
pred[900]=native
valid=np.isfinite(np.stack(list(pred.values()))).all((0,1))
def stats(s,ref,labels):
    m=evaluate(labels,s)
    rank=lambda z:z.argsort().argsort()
    k=m['topN']
    m.update(rho=float(np.corrcoef(rank(s),rank(ref))[0,1]),mae=float(abs(sigmoid(s)-sigmoid(ref)).mean()),
        overlap=len(set(s.argsort()[-k:])&set(ref.argsort()[-k:])))
    return m
groups={}
for key,ix in [('All',valid),('Step 750',valid&(policy==750)),('Epoch 10',valid&(policy==0))]:
    groups[key]={}
    for name,j in zip(a['names'],range(len(native))):
        groups[key][name]={size:stats(s[j,ix],native[j,ix],y[ix]) for size,s in pred.items()}
    print(key)
    for size,m in groups[key]['R0 linear'].items():
        print(size,*[round(m[k],5) for k in ['rho','mae','overlap','auc','ap','loss','top']],round(timing.get(size,{}).get('seconds',0),2))
if len(timing)==6:
    import shutil
    for file in root.glob('example-*.webp'):shutil.copyfile(file,out/file.name)
    save(out/'resolution.json',dict(timing=timing,groups=groups,examples=[r['digest'] for r in plan[:6]]))
