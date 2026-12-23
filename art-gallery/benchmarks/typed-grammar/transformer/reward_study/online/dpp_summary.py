"""Compare matched training blocks and independently sampled collections."""
from pathlib import Path
import json,re
import numpy as np
from dpp_reward import credit
base=Path('online/keeper_e10_live')
out=Path('../../../../dist/graph-training/rloo/keeper-e10/live')
def read(path):return json.loads(path.read_text())
m=read(base/'dpp/matched.json')
assert len(m)==500
z=np.load(base/'dpp/dino.npz')
feats=dict(zip(z['keys'],z['x'][:,1]))
summary={}
for name,offset in [('Archive',0),('DPP',250)]:
    a=m[offset:offset+250]
    logs=read(out/('continuous.json' if not offset else 'dpp-run.json'))['rows']
    if not offset:logs=logs[1000:1250]
    assert len(a)==len(logs)==250 and all(x['step']==y['batch'] and y['rendered']==x['n'] for x,y in zip(a,logs))
    if offset:np.testing.assert_allclose([x['distance'] for x in a],[x['distance'] for x in logs],atol=1e-6)
    def stats(lo,hi):
        block=a[lo:hi]
        n=sum(x['n'] for x in block)
        rates={k:sum(x[k] for x in block)/n for k in ['disk','seven','hyper','wallpaper','cross','flow','relief','bloom']}
        return dict(n=n,**rates,distance=np.mean([x['distance'] for x in block]),**{k:np.mean([x[k] for x in logs[lo:hi]]) for k in ['quality','generatedNodes','kl','seconds']})
    summary[name]=[stats(0,250)]+[stats(i,i+50) for i in range(0,250,50)]
    print(name)
    for r in summary[name]:print(r['n'],*[round(r[k],5) for k in ('disk','seven','hyper','wallpaper','relief','cross','flow','distance','quality')])
for step,dpp in [(1000,False),(1250,False),(1250,True)]:
    name='DPP' if dpp else 'Archive' if step==1250 else 'Start'
    path=('dpp-' if dpp else '')+'audit'+str(step)
    folder=base/path
    rows=read(out/path/'data.json')['rows']
    x=[];q=[];scores={}
    for j in range(step,step+3):
        f=np.load(folder/f'features-{j}.npz')
        b=read(folder/f'batch-{j}.json')['rows']
        xx=f['dino'] if dpp else np.stack([feats[f'runs/keeper-e10.v3-{step}/{j}-{k}.webp'] for k in f['valid']])
        prob=np.array([b[k]['quality'] for k in f['valid']])
        x.extend(xx);q.extend(prob)
        if dpp:
            cost=[b[k]['generatedNodes'] for k in f['valid']]
            r,_,_,_,_=credit(prob,xx,cost,**read(base/'dpp/scale.json'))
            np.testing.assert_allclose(r,[b[k]['reward'] for k in f['valid']],atol=1e-5)
            scores.update({f'{j}-{k}':float(s) for k,s in zip(f['valid'],r)})
    x=np.array(x,float);x/=np.linalg.norm(x,axis=1,keepdims=True)
    sim=x@x.T
    q=np.array(q);n=len(q)
    rng=np.random.default_rng(1250)
    def test(ix):
        gram=sim[np.ix_(ix,ix)]
        w=np.sqrt(q[ix]/.1)
        return [np.linalg.slogdet(np.eye(128)+gram*a[:,None]*a)[1]/128 for a in [w,np.ones_like(w)]]
    u,div=np.mean([test(rng.choice(n,128,replace=False)) for j in range(64)],0)
    np.fill_diagonal(sim,-1)
    metrics=dict(utility=u,equalWeight=div,dinoNN=float(np.mean(1-np.partition(sim,-5,axis=1)[:,-5:].mean(1))),
        disk=sum(bool(re.search(r'map_hyperbolic\(\d+,disk,',r['code'])) for r in rows),seven=sum(bool(re.search(r'map_hyperbolic\(\d+,disk,7\)',r['code'])) for r in rows))
    print(name,metrics)
    summary[name+'Draws']=metrics
    if dpp:summary['net']=scores
(out/'dpp-comparison.json').write_text(json.dumps(summary))
if (base/'dpp/incentives.jsonl').exists():
    batches=[json.loads(s) for s in (base/'dpp/incentives.jsonl').read_text().splitlines()]
    assert len(batches)==250
    a=[]
    for (j,q,adv,old,cost),r in zip(batches,m[250:]):
        assert j==r['step'] and len(q)==len(r['isDisk'])
        h=np.array(r['isDisk'],bool)
        assert h.sum()==r['disk']
        def gap(x):
            x=np.asarray(x)
            return (x[h].mean()-x[~h].mean())/x.std()
        a.append([gap(q),gap(old),gap(adv),np.corrcoef(old,adv)[0,1],np.mean(np.sign(old)==np.sign(adv)),np.mean(h)])
    summary['incentives']=np.mean(a,axis=0).tolist()
    print('gap Q, old, new, corr, sign agreement, prevalence',summary['incentives'])
    print(np.mean(a[:50],axis=0),np.mean(a[-50:],axis=0))
    (out/'dpp-comparison.json').write_text(json.dumps(summary))
