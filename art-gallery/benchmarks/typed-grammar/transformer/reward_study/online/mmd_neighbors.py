"""Reconstruct MMD credit for epoch 9 or a locally re-encoded MMD checkpoint."""
import gzip, json, shutil, sys
from pathlib import Path
import numpy as np

here = Path(__file__).resolve().parent
base = here / '../../../../../dist/graph-training/rloo/keeper-e10'
out = base / 'mmd-neighbors'
out.mkdir(exist_ok=True)
bank = np.load(here / 'keeper-estimator/kernel.npz')
K,T,w = (bank[key].astype(float) for key in ('K','T','w'))
w /= w.sum()
atlas = json.loads((base/'keeper-atlas/data.json').read_text())
idx = np.load(here/'head-bench/keeper-atlas.npz')
np.testing.assert_array_equal(idx['ids'], [r['id'] for r in atlas])
labels = np.concatenate([np.load(here/f)['y'] for f in ['grammar_bench/split.npz']+
                         [f'grammar_active{x}/labels.npz' for x in ('','2','3')]])
meta = np.load(here/'keeper-mmd/meta.npz')
tr = meta['tr']
np.testing.assert_array_equal(idx['index'], tr[labels[tr].astype(bool)])
assert T.shape == (507,len(atlas)) and len(w)==len(atlas)==2513
keepers = []
for r,weight in zip(atlas,w):
    assert (base/r['file']).is_file()
    keepers.append(dict(file=r['file'],q=r['scores']['base'],weight=weight,id=r['id']))

def distance(sim):
    # Invert the strictly decreasing kernel for d=(1-cosine)/scale.
    lo,hi = np.zeros_like(sim),np.full_like(sim,32.)
    for _ in range(48):
        d=(lo+hi)/2
        k=sum(np.exp(-s*d) for s in (.5,2,8))/3
        lo,hi=np.where(k>sim,d,lo),np.where(k>sim,hi,d)
    np.testing.assert_allclose(k,sim,atol=1e-10)
    return d

step=int(sys.argv[1]) if len(sys.argv)>1 else 0
if step:
    cache=here/'mmd-rebuild'
    x=np.load(cache/f'{step}.npy').astype(float)
    y=np.load(cache/'keepers.npy').astype(float)
    ref=np.load(cache/'reference.npy').astype(float)
    # Infer the original bandwidth from off-diagonal pairs, independent of RL scores.
    pairs=np.triu_indices(len(ref),1)
    scale=np.median((1-ref@ref.T)[pairs]/distance(K[:len(ref),:len(ref)][pairs]))
    def kernel(a,b):
        d=np.maximum(0,1-a@b.T)/scale
        return sum(np.exp(-s*d) for s in (.5,2,8))/3
    err=abs(kernel(ref,y)-T[:len(ref)])
    print('scale, reference pair errors (median, p99, max)',scale,np.percentile(err,[50,99,100]))
    assert np.quantile(err,.99)<.001
    K,T=kernel(x,x),kernel(x,y)
    YY=kernel(y,y)
    stats=json.loads((base/f'mmd9/{step}/progress.json').read_text())['files']['reuse/eval.json']
    history=json.loads((base/'mmd9/mmd-history.json').read_text())
    pooled=next(r for r in history if r['step']==step)
    out=out/str(step)
    out.mkdir(exist_ok=True)
draws,groups,logged=[],[],[]
for j in range(4):
    path=here/f'grammar_pilot250/initial/eval{j}'
    if step:
        path=here/f'grammar_mmd9/{step}/reuse/eval{j}'
        with gzip.open(path/'rows.gz') as f:
            rows=json.load(f)
    data=np.load(path/'features.npz')
    start=len(draws)
    for i,q in zip(data['ix'],data['q']):
        key=int(i)+128*j
        if step:
            assert abs(rows[i]['q']-q)<1e-6
            logged.append(rows[i]['reward'])
        else: shutil.copyfile(path/f'{i}.webp',out/f'{key}.webp')
        draws.append(dict(id=key,q=float(q),batch=j+1))
    groups.append(np.arange(start,len(draws)))
q=np.array([r['q'] for r in draws])
if not step:np.testing.assert_allclose(q,meta['q'])
views=[]
for ids in [np.arange(len(draws)),*groups]:
    n=len(ids)
    peers=K[np.ix_(ids,ids)].copy()
    np.fill_diagonal(peers,0)
    cross=T[ids]
    t=cross@w
    p=peers.sum(1)/(n-1)
    if step:
        for weights,key in [(w,'weighted'),(np.ones_like(w)/len(w),'equal')]:
            if len(views) and key=='equal':continue
            discrepancy=p-2*(cross@weights)+weights@YY@weights
            expected=stats[len(views)-1]['mmd2'] if views else pooled[key]
            print('MMD²',key,discrepancy.mean(),expected,flush=True)
            assert abs(discrepancy.mean()-expected)<2e-5
            if views:
                errors=abs(q[ids]-11.2*discrepancy-np.asarray(logged)[ids])
                print('reward error mean/max',errors.mean(),errors.max())
                assert errors.mean()<.002 and errors.max()<.02
    quality=(q[ids]-q[ids].mean())*n/(n-1)
    attraction=22.4*(t-t.mean())*n/(n-1)
    repulsion=-22.4*(p-p.mean())*n/(n-2)
    adv=quality+attraction+repulsion
    # Independent leave-one-out test. The constant cancels.
    a=q[ids]+22.4*t
    full=a.mean()-11.2*peers.mean()*n/(n-1)
    for i in range(n):
        keep=np.arange(n)!=i
        loo=a[keep].mean()-11.2*peers[np.ix_(keep,keep)].sum()/((n-1)*(n-2))
        assert abs(n*(full-loo)-adv[i])<1e-9
    nearest=cross.argmax(axis=0)
    sim=cross.max(axis=0)
    print(n,len(set(nearest)),sim.min(),sim.max(),adv.mean())
    def neighbors(matrix):
        indices=np.argsort(-matrix,axis=1,kind='stable')[:,:8]
        distances=distance(np.take_along_axis(matrix,indices,axis=1))
        assert np.all(np.diff(distances,axis=1)>=0)
        return [list(zip(i,d)) for i,d in zip(indices.tolist(),distances.tolist())]
    # Indices refer to the original sample order of this view, never table order.
    np.fill_diagonal(peers,-np.inf)
    near_peers=neighbors(peers)
    assert all(i!=j for i,row in enumerate(near_peers) for j,_ in row)
    views.append(dict(nearPeers=near_peers,nearKeepers=neighbors(cross),samples=[dict(**draws[k],quality=quality[i],attraction=attraction[i],
        repulsion=repulsion[i],adv=adv[i],t=t[i],peer=p[i]) for i,k in enumerate(ids)],
        matches=list(zip(nearest.tolist(),distance(sim).tolist(),sim.tolist()))))
if step:
    np.savez(cache/f'kernel-{step}.npz',K=K,T=T,w=w,scale=scale,YY=YY)
tmp=out/'data.tmp'
tmp.write_text(json.dumps(dict(keepers=keepers,views=views),allow_nan=False,separators=(',',':')))
tmp.replace(out/'data.json')
