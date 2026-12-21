"""Stage the combined reward experiment with calibration from pretrained draws only."""
from keeper_e10_draw import d
import numpy as np
from pathlib import Path
import shutil
target=d/'rl2'
target.mkdir(exist_ok=True)
head=np.load(d/'keeper.npz')
np.savez(target/'head.npz',weight=head['weight'],bias=head['bias'])
x=np.vstack([np.load(d/f'eval/0-{i}.npz')['tips'] for i in range(3)])
cal=1/(1+np.exp(-(x@head['weight']+head['bias'])))
assert len(cal)==383 and np.all(np.isfinite(cal))
np.save(target/'cal.npy',cal)
shutil.copy('online/keeper_e10_rl.py',target/'round.py')
for name in ('blind_draw.py','run.sh'):
    (target/name).write_text((d/'rl'/name).read_text().replace('keeper-e10.v1','keeper-e10.v2'))
