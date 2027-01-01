"""Frozen survey and archived blind votes for encoder evaluations."""
from pathlib import Path
import numpy as np,json
from scipy.special import expit
out=Path('../../../../../dist/graph-training/rloo/keeper-e10/keeper-gain')
a=dict(np.load(out/'scores.npz'))
labs=[np.load(p) for p in ['grammar_bench/split.npz','grammar_active/labels.npz','grammar_active2/labels.npz','grammar_active3/labels.npz']]
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
te=np.load('grammar_active3/results.npz')['target']
blind=[]
for tag,f in [('1750-3620','keeper_e10_live/direct1750-3620'),('6000','blind6000')]:
    v=json.loads(Path(f+'/votes.json').read_bytes())
    m=json.loads((out.parent/f'live/blind-direct{tag}-v2/manifest.json').read_bytes())
    assert v['viewed']==list(range(1500)) and v['hashes']==[r['sha'] for r in m]
    blind.extend(i in v['keepers'] for i in range(1500))
y=np.concatenate([l['y'] for l in labs]+[blind]).astype(bool)
s=a['s']
assert len(y)==len(s) and not np.intersect1d(tr,te).size
def cost(z,i):return np.sum((z[i]>=0)&~y[i])
def shift(z,i,n):
    q=np.sort(z[i][~y[i]])[::-1]
    return -(q[n-1]+q[n])/2 if n else -q[0]-1e-6
