"""Fit only from a completed fresh00 export. No warm start or historical labels."""
import hashlib,json,sys
from pathlib import Path
import numpy as np
from tiers import parse_tiers,fit_tiers

def train(ballot):
    d=Path('online/fresh00')
    root=Path('../../../../dist/graph-training/rloo')
    manifest=json.loads((root/'online-fresh00/groups.json').read_text())
    groups,targets,weights,keep=parse_tiers(ballot,manifest,'prodegal-online-round-fresh00-tiers-v1')
    if len(groups)<2:raise ValueError('Need at least two ranked sets')
    z=np.load(d/'full_features.npz')
    x=z['x'].astype(float)
    assert x.shape==(160,768) and np.allclose(np.linalg.norm(x,axis=1),1)
    assert list(z["hashes"])==[h for m in manifest for h in m["detailHashes"]]
    keys=[]
    for m in manifest:
        for name,digest in zip(m['images'],m['detailHashes'],strict=True):
            key=Path(name).name
            assert hashlib.sha256((root/'online-fresh00/detail'/(key+'.webp')).read_bytes()).hexdigest()==digest
            keys.append(key)
    assert keys==z['keys'].tolist() and len(set(keys))==160
    w=fit_tiers(x,groups,targets,weights,l2=1.)
    np.savez(d/'head.npz',weight=w,groups=groups,targets=targets,weights=weights,keep=np.array(keep),l2=1.)
    print(len(groups),'rankings,',int((targets==1).sum()),'strict pairs,',int((targets==.5).sum()),'ties')
if __name__=='__main__':train(json.loads(Path(sys.argv[1]).read_text()))
