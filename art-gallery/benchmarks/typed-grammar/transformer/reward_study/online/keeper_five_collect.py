"""Collect compact evaluation scores and verify the rolling state on the remote."""
import sys,subprocess,io
from pathlib import Path
import numpy as np
folder=Path('../../../../../dist/graph-training/rloo/keeper-e10/keeper-five')
folder.mkdir(exist_ok=True)
remote="""cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088 && source ../../../env.sh && python -"""
code="""
from pathlib import Path
import numpy as np,torch,sys
out={}
for run,names in [('keeper-five-light',['concept','experts','evolution']),('keeper-five',['attention','joint'])]:
    p=Path(run)
    st=torch.load(p/'latest.pt',map_location='cpu',weights_only=False)
    for name in names:
        if name not in st['done']:
            assert partial and name=='joint'
            continue
        ck=st['done'][name]
        assert ck['step']==dict(attention=160,joint=160,concept=100,experts=100,evolution=65)[name]
        assert ck['optimizer']
        out[name]=np.load(p/(name+'.npz'))['d']
    out[run]=np.load(p/'dataset.npz')['s']
out['alignment']=np.load('keeper-five-light/target.npz')['alignment']
np.savez(sys.stdout.buffer,**out)
"""
blob=subprocess.check_output([sys.executable,'../../../../title-lora/cuda/remote.py','--host','aerlevsedi',remote],input=('partial='+str('--partial' in sys.argv)+'\n'+code).encode())
data=dict(np.load(io.BytesIO(blob)))
assert all(np.isfinite(a).all() for a in data.values())
print([(k,v.shape) for k,v in data.items()],data['alignment'])
(folder/'tmp').write_bytes(blob)
(folder/'tmp').replace(folder/'scores.npz')
