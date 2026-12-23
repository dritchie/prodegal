"""Train through round 250 and evaluate against untouched round 500."""
import gzip,json,numpy as np
from keeper_e10_train import d,out,read,sequence_families,experiment,save
from keeper_moe import train_grid,predict,cache
from keeper_losses import sigmoid,evaluate
dest=d/'retro'
dest.mkdir(exist_ok=True)
def records(step, floor=False):
    folder=d/('eval2' if step==250 else f'eval{step}')
    if floor:folder=d/f'eval-floor{step}'
    rows=read(folder/'predictions.json')
    votes=read(folder/'votes.json')
    assert votes['hashes']==[r['sha'] for r in rows]
    assert votes['viewed']==list(range(len(rows)))
    batches={}
    features={}
    for k in (0,step):
        for i in range(3):
            key=f'{k}-{i}'
            batches[key]=read(folder/f'{key}.json')['ids']
            z=np.load(folder/f'{key}.npz')
            for n,h,t in zip(z['valid'],z['hashes'],z['tips'],strict=True):
                features[f'{key}-{n}']=(str(h),t)
    for j,r in enumerate(rows):
        key,n=r['name'].rsplit('-',1)
        digest,t=features[r['name']]
        assert digest==r['digest']
        yield batches[key][int(n)],t,j in votes['keepers'],r['policy'],r['sha'],f"blind-floor{step}-v2/{digest}" if floor else f"blind{step}-v2/{digest}"

def setup():
    a=np.load(d/'split.npz')
    v=read(d/'votes.json')
    assert list(a['ids'])==v['viewed']
    batches={}
    seq=[]
    for i in v['viewed']:
        if i//64 not in batches:batches[i//64]=json.loads(gzip.decompress((d/f'{i//64}.json.gz').read_bytes()))['rows']
        seq.append(batches[i//64][i%64]['ids'])
    rows=list(records(250))+list(records(500))
    family=sequence_families(seq+[r[0] for r in rows])
    f,p,t=np.split(family,[len(seq),len(seq)+762])
    fold=a['fold']
    assignment=dict(zip(f,fold))
    rng=np.random.default_rng(500251)
    for label in (True,False):
        for ix,g in enumerate(rng.permutation(sorted(set(p[np.array([r[2] for r in rows[:762]])==label])-set(assignment)))):
            assignment[g]=1+ix%4
    extra=np.array([assignment[g] for g in p])
    keep=extra!=0
    assert not set(f[fold==0])&set(np.r_[f[fold!=0],p[keep]])
    seen=np.isin(t,np.r_[f[fold!=0],p[keep]])
    print('excluded 250 holdout family',sum(~keep),'500 related to training',seen.sum(),'exact overlap',len(set(v['hashes'])&{r[4] for r in rows}))
    np.savez(dest/'split.npz',family=family,extra=extra,seen=seen,roll=np.array([r[1] for r in rows]),labels=[r[2] for r in rows],policy=[r[3] for r in rows],hashes=[r[4] for r in rows],keys=[r[5] for r in rows])

def features(start,end,folder,keys,hashes):
    parts=[]
    for i in range(start,end,192):
        arrays=[]
        for name in ['full_features.npz','sig.npz']:
            with np.load(d/folder/str(i)/name) as a:
                k=i-start
                assert list(a['keys'])==list(keys[k:k+192]) and list(a['hashes'])==list(hashes[k:k+192])
                arrays.append(a['x'])
        parts.append(np.hstack(arrays))
    return np.vstack(parts).astype(float)/np.sqrt(2)

def fit_r1():
    a=np.load(d/'split.npz')
    v=read(d/'votes.json')
    b=np.load(dest/'split.npz')
    x=features(0,4144,'features',list(map(str,a['ids'])),v['hashes'])
    orig=np.load(d/'keeper.npz')
    np.testing.assert_allclose(x@orig['weight']+orig['bias'],orig['scores'],atol=1e-6)
    add=features(12,774,'review-features',b['keys'],b['hashes'])[:762]
    keep=(b['extra']!=0)&~np.isin(b['hashes'][:762],v['hashes'])
    fold=np.r_[a['fold'],b['extra'][keep]]
    family=np.r_[b['family'][:4144],b['family'][4144:4906][keep]]
    y=np.r_[a['labels'],b['labels'][:762][keep]]
    x=np.vstack([x,add[keep]])
    print('R1',sum(fold!=0),sum(y[fold!=0]),flush=True)
    w,bias,s,report=experiment(x,y,fold)
    np.savez(dest/'linear.npz',weight=w,bias=bias)
    save(dest/'linear.json',report)
    print(report['reg'],[round(m['loss'],6) for m in report['cv']],flush=True)
    # Same shared L2 as the R0 MoE. CV selects specialist and gate penalties.
    from keeper_e10_train import fit
    u,c=fit(x,y,fold!=0,.05)
    train_grid(x,y,fold,family,dest,x@u+c)

def assess(x,y,family):
    s=[]
    for path in (d/'keeper.npz',dest/'linear.npz'):
        m=np.load(path)
        s.append(x@m['weight']+m['bias'])
    for path in (cache/'model.npz',dest/'model.npz'):
        s.append(predict(x,np.load(path))[0])
    rng=np.random.default_rng(25310)
    _,group=np.unique(family,return_inverse=True)
    n=group.max()+1
    idx=rng.integers(n,size=(4000,n))
    sizes=np.bincount(group)[idx].sum(1)
    results=[]
    for j,z in enumerate(s):
        b=s[j-j%2]
        delta=np.logaddexp(0,z)-np.logaddexp(0,b)-y*(z-b)
        ci=np.percentile(np.bincount(group,weights=delta)[idx].sum(1)/sizes,[2.5,97.5])
        m=evaluate(y,z)
        m.update(ci=ci.tolist(),delta=float(delta.mean()),move=float(np.mean(np.abs(sigmoid(z)-sigmoid(b)))))
        results.append(m)
    return results

def evaluate_all():
    b=np.load(dest/'split.npz')
    test=np.load(cache/'holdout.npz')
    results={'Permanent holdout':assess(test['x'],test['y'],test['family'])}
    native=features(12,1540,'review-features',b['keys'],b['hashes'])[762:]
    roll=b['roll'][762:]
    y=b['labels'][762:].astype(float)
    policy=b['policy'][762:]
    fam=b['family'][4906:]
    orig=np.load(d/'keeper.npz')
    np.testing.assert_allclose(sigmoid(roll@orig['weight']+orig['bias']),[r['score'] for r in read(d/'eval500/predictions.json')],atol=1e-6)
    np.testing.assert_allclose(predict(roll,np.load(cache/'model.npz'))[0],np.load(d/'eval500/moe-v1.npz')['s'],atol=1e-6)
    clean=~(b['seen']|np.isin(b['hashes'][762:],read(d/'votes.json')['hashes']+list(b['hashes'][:762])))
    for name,x in [('Rollout',roll),('Native',native)]:
        for label,mask in [('All',policy>=0),('Pretrained',policy==0),('Step 500',policy==500),('Unseen families',clean)]:
            results[name+' · '+label]=assess(x[mask],y[mask],fam[mask])
    for key,rows in results.items():
        print(key,rows[0]['count'],rows[0]['yes'],[(round(m['loss'],5),round(m['ap'],4),round(m['auc'],4),m['top'],round(m['expected'],1)) for m in rows])
    save(out/'retro.json',results)

if __name__=='__main__':
    setup()
    fit_r1()
    evaluate_all()
