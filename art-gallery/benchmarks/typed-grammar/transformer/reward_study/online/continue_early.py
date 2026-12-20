"""Resume dual500 with the validation-selected combined head."""
from pathlib import Path
import shutil,numpy as np
from rank_solver import solve
prev=Path('online/dual500')
d=Path('online/dual750')
d.mkdir(exist_ok=True)
z=np.load(prev/'refit.npz')
assert z['groups'].shape==(420,6,2) and (z['targets']==1).sum()==1723
h=np.load('online/early500/lbfgs.npz')
a,b=z['groups'].transpose(2,0,1)
trajectory=[]
solve((z['x'][a]-z['x'][b]).reshape(-1,1536),z['targets'].ravel(),z['weights'].ravel(),
      np.full(1536,.125),lambda i,u:trajectory.append(u))
assert h['step']==1
np.testing.assert_allclose(trajectory[1],h['weight'],atol=1e-8)
assert not np.allclose(h['weight'],z['weight'])
shutil.copy('online/early500/lbfgs.npz',d/'head.npz')
np.savez(d/'training.npz',x=z['x'],groups=z['groups'],family=z['family'],train=np.ones(len(z['family']),bool),y=z['targets'],w=z['weights'])
s=(prev/'round.py').read_text()
for old,new in [('limit=500','limit=750'),('dual250.v1/policy-250.pt','dual500.v1/policy-500.pt'),('assert start==250','assert start==500'),('941500','941750'),('83000000+step','85000000+step')]:
    assert s.count(old)==1
    s=s.replace(old,new)
(d/'round.py').write_text(s)
for name in ['blind_draw.py','kl_update.py']:shutil.copy(prev/name,d)
(d/'run.sh').write_text((prev/'run.sh').read_text().replace('dual500.v1','dual750.v1').replace(' 500 dual',' 750 dual'))
