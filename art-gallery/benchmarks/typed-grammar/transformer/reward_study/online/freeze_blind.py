"""Freeze both reward predictions after selecting the ballot and before collecting votes."""
import json,sys,hashlib
from pathlib import Path
import numpy as np
step=int(sys.argv[1])
root=Path('../../../../dist/graph-training/rloo')
study=('adaptive' if '--adaptive' in sys.argv else 'blind')+str(step)
out=root/f'online-{study}'
d=Path(f'online/{study}')
assert not (out/'results.json').exists()
read=lambda f: json.loads(f.read_text())
keys=[]
vectors=[]
for plan,g in zip(read(d/'plan.json'),read(out/'groups.json'),strict=True):
    assert sum(plan['current'])==2
    for name,key,digest in zip(plan['files'],g['images'],g['detailHashes'],strict=True):
        b,i=name.rsplit('-',1)
        with np.load(d/f'{b}.npz') as z:
            j,=np.flatnonzero(z['valid']==int(i))
            assert str(z['hashes'][j])==Path(key).name
            vectors.append(z['tips'][j])
        assert hashlib.sha256((out/'detail'/(Path(key).name+'.webp')).read_bytes()).hexdigest()==digest
        keys.append(key)
assert len(keys)==len(set(keys))==160
x=np.array(vectors,dtype=float)
assert x.shape==(160,768) and np.allclose(np.linalg.norm(x,axis=1),1)
if step==250 and study=='blind250':
    # Keep full review predictions distinct from rollout-resolution diagnostics.
    dest=Path('online/fresh00')
    w=np.load(dest/'head.npz')['weight']
    assert np.array_equal(w,np.load(d/'head.npz')['weight'])
    full=np.load(d/'full_features.npz')
    assert list(full['keys'])==[Path(k).name for k in keys]
    assert list(full['hashes'])==[h for g in read(out/'groups.json') for h in g['detailHashes']]
    scores=dict(review=full['x']@w,rollout=x@w)
    f=d/'predictions.npz'
else:
    dest=Path('online/feedback')
    assert np.array_equal(np.load(d/'head.npz')['weight'],np.load(dest/'head.npz')['weight'])
    scores={name:x@np.load(p/'head.npz')['weight'] for name,p in [('baseline',Path('online/round6')),('updated',d)]}
    f=dest/f'predictions-{study if study.startswith("adaptive") else step}.npz'
if not f.exists():np.savez(f,**scores)
for k,y in scores.items():assert np.array_equal(y,np.load(f)[k])
print('Verified images and predictions',len(keys))

if study.startswith('adaptive'):
    np.savez(dest/f'{study}.npz',hashes=[Path(k).name for k in keys],x=x)
    raise SystemExit
# Produce the pre-vote audit with the exact training head. Keep it off the
# ballot to avoid revealing checkpoint identities to the reviewer.
import subprocess
subprocess.run([sys.executable,'online/trends.py',str(step)],check=True)
