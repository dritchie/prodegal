"""Matched contexts from earlier independent audits, scored on the 1750 audit."""
import numpy as np,json,re
from keeper_versions import d,out,read,root,predict,save
from keeper_losses import sigmoid
from floor_replay_remote import score
from dpp_reward import credit
from dpp_coupling import terms,coverage
l,m=[dict(np.load(root/'floor-1750'/f)) for f in ('linear.npz','model.npz')]
old=np.load(root/'through-1000/linear.npz')
params=read(d/'dpp/floor.json')
center=np.load(d/'dpp/center.npy')
def norm(x):return x/np.linalg.norm(x,axis=1,keepdims=True)
def sample(steps):
    x=[];q=[];rows=[];cost=[];net=[]
    for s in steps:
        path=f'floor-audit{s}'
        lookup={r['name']:r for r in read(out/path/'data.json')['rows']}
        for i in range(s,s+3):
            z=np.load(d/path/f'features-{i}.npz')
            b=read(d/path/f'batch-{i}.json')['rows']
            v=z['tips'].astype(float)
            prob,routes=score(v,l,m)
            np.testing.assert_allclose(prob[1],sigmoid(predict(v,m)[0]))
            p=np.vstack([sigmoid(v@old['weight']+old['bias']),prob])
            nodes=[b[k]['generatedNodes'] for k in z['valid']]
            vals=[credit(a,z['dino'],nodes,center=center,**params) for a in p]
            np.testing.assert_allclose(vals[0][0],[b[k]['reward'] for k in z['valid']],atol=1e-5)
            x.extend(z['dino']);q.extend(p.T);cost.extend(vals[0][3]);net.extend(np.array([r[0] for r in vals]).T)
            rows.extend(lookup[f'{i}-{k}'] for k in z['valid'])
    return norm(norm(np.asarray(x,float))-center),np.array(q).T,rows,np.array(cost),np.array(net).T
X,Q,R,_,_=sample([1250,1500])
Y,P,B,cost,net=sample([1750])
assert not set(r['digest'] for r in R)&set(r['digest'] for r in B)
gram=X@X.T;cross=Y@X.T
def flag(rows,k):
    return np.array([bool(re.search(r'map_hyperbolic\(\d+,disk,',r['code'])) if k=='disk' else k in r['ops'] for r in rows])
results={}
for key in ['disk','map_wallpaper','cross_relief','relief']:
    h=flag(B,key);g=flag(R,key)
    rng=np.random.default_rng(1750)
    mixes=[0,.05,.1,.15,.25,.4,.5]+([.65,.8] if g.sum()>110 else [])
    sets=[]
    for _ in range(48):
        a,b=rng.permutation(np.flatnonzero(g)),rng.permutation(np.flatnonzero(~g))
        sets.append([np.r_[a[:round(127*f)],b[:127-round(127*f)]] for f in mixes])
    gaps=[]
    for q,p in zip(Q,P):
        u,H,_=terms(p,.4,'Floor',.7)
        A=terms(q,.4,'Floor',.7)[1]
        c=np.array([[coverage(ix,A,gram,cross) for ix in batch] for batch in sets])
        vals=params['scale']*(u+np.log1p(-H*c))-cost
        gaps.append(((vals[:,:,h].mean(2)-vals[:,:,~h].mean(2)).mean(0)/vals.std(2).mean(0)).tolist())
    print(key,h.sum(),np.round(gaps,3),flush=True)
    results[key]=dict(mixes=mixes,gaps=gaps)
save(out/'floor-pressure.json',dict(curves=results,net=net.tolist(),p=P.tolist(),names=[r['name'] for r in B]))
