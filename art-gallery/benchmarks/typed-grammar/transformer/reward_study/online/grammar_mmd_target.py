"""Build and validate once from frozen study features in keeper12088."""
from pathlib import Path
exec(Path('head_bench_fit.py').read_text().split('with torch.no_grad():\n pred=torch.stack')[0])
from grammar_mmd import *
z=np.load('keeper-estimator/kernel.npz')
w=tensor(z['w']);w/=w.sum()
a=tips_features(xtr+center)
b=a[tr<12088][:4000]
scale=(1-(b[::2]*b[1::2]).sum(1)).median()
keepers=a[y.bool()]
assert len(keepers)==len(w)==2513
constant=w@kernel(keepers,keepers,scale)@w
tmp=Path('mmd9/target.tmp.npz')
np.savez(tmp,w=w.cpu().numpy(),y=keepers.cpu().numpy(),constant=constant.item(),scale=scale.item())
e=epoch['x'][-len(z['K']):]
q=np.load('keeper-mmd/meta.npz')['q']
r,v,m=Target(tmp).compute(q,e)
ref=credit(q,z['K'].astype(float),z['T'].astype(float)@z['w'],constant.item())
np.testing.assert_allclose(r,ref[0],atol=.0001)
np.testing.assert_allclose(v,ref[1],atol=.0001)
np.testing.assert_allclose(r.mean(),q.mean()-LAMBDA*m,atol=1e-6)
print('matched',len(v),len(w),scale.item(),constant.item(),q.mean(),m,r.mean(),v.std())
tmp.replace('mmd9/target.npz')
