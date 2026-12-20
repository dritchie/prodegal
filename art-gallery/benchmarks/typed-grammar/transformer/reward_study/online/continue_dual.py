"""Stage step 251–500. Calibrate on the original epoch-10 sample before restoring."""
from pathlib import Path
import numpy as np,shutil
prev=Path('online/dual250')
d=prev.parent/'dual500'
d.mkdir(exist_ok=True)
z=np.load(prev/'refit.npz')
assert z['weight'].shape==(1536,) and np.isfinite(z['weight']).all()
assert z['groups'].shape==(380,6,2) and (z['targets']==1).sum()==1574
np.savez(d/'head.npz',weight=z['weight'])
np.savez(d/'training.npz',x=z['x'],groups=z['groups'],family=z['family'],train=np.ones(len(z['family']),bool),y=z['targets'],w=z['weights'])
s=(prev/'round.py').read_text().replace('limit=250','limit=500')
assert 'torch.manual_seed(941250)\n        start=0' in s
s=s.replace('torch.manual_seed(941250)\n        start=0',"""state=torch.load('runs/dual250.v1/policy-250.pt',map_location='cpu',weights_only=True)
        start=state['step']
        assert start==250 and state['optimizer']['state']
        model.load_state_dict(state['model'])
        opt.load_state_dict(state['optimizer'])
        archive=state['archive']
        # The previous audit consumed the next three batches from the saved RNG.
        torch.manual_seed(941500)
        print('Restored',start,len(opt.state),archive.shape,flush=True)""")
s=s.replace('81000000+step','83000000+step').replace('if step==0 or','if step==start or')
(d/'round.py').write_text(s)
for name in ['blind_draw.py','kl_update.py']:shutil.copy(prev/name,d)
(d/'run.sh').write_text((prev/'run.sh').read_text().replace('dual250.v1','dual500.v1').replace(' 250 dual',' 500 dual'))
