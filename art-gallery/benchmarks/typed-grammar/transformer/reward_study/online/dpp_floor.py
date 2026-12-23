"""Freeze the replay center and match the pre-penalty scale of the step-1000 run."""
from dpp_pressure import pool,k,np,D,json
from dpp_reward import credit
z=np.load(D/'dpp/dino.npz')
k.dinodata=dict(zip(z['keys'],zip(z['hashes'],z['x'][:,1])))
x,_,scores,rows=pool(1000,False)
q=scores['through-1000 linear']
center=x.mean(0)
params=dict(beta=.4,floor=.7,weight=.125)
old=[];g=[];i=0
for step in range(1000,1003):
    root=D/'audit1000'
    raw=json.loads((root/f'batch-{step}.json').read_text())['rows']
    valid=np.load(root/f'features-{step}.npz')['valid']
    ix=slice(i,i+len(valid))
    assert [r['name'] for r in rows[ix]]==[f'{step}-{j}' for j in valid]
    old.extend(raw[j]['reward']+raw[j]['penalty'] for j in valid)
    g.extend(credit(q[ix],x[ix],[raw[j]['generatedNodes'] for j in valid],1,center=center,**params)[2])
    i+=len(valid)
assert i==len(x)
params['scale']=float(np.std(old)/np.std(g))
print(params)
np.save(D/'dpp/center.npy',center)
(D/'dpp/floor.json').write_text(json.dumps(params))
