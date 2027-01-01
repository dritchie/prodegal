"""Resolve operation presence in archived vote order."""
import gzip,json,hashlib
from pathlib import Path
from functools import lru_cache
import numpy as np
def tags(x):
    if isinstance(x,list):
        for child in x:yield from tags(child)
    elif isinstance(x,dict):
        for k in ('op','method','treatment'):
            if x.get(k)=='relief':
                yield 'relief'
                yield 'relief treatment' if k=='op' and 'palette' in x else 'relief '+k
        if 'symmetry' in x:
            mode=x['symmetry']['mode']
            yield mode
            if mode in ('mirrorX','mirrorY','mirrorXY','rotate','dihedral','tile','brick','glide','wallpaper','hyperbolic'):yield 'symmetry'
        for child in x.values():yield from tags(child)
@lru_cache(None)
def audit(root):
    old=Path('keeper_e10_live/direct1750-3620')
    new=Path('blind6000')
    @lru_cache(None)
    def batch(key):
        ids=np.load(old/(key+'.npz'))['valid']
        return dict(zip(ids,json.loads((old/(key+'-graphs.json')).read_text()),strict=True))
    @lru_cache(None)
    def block(i,j):return json.load(gzip.open(new/f'{i}-{j}.gz'))
    ops=[];paths=[];mismatch=0
    for tag,source in [('1750-3620',old/'plan.json'),('6000',new/'key.json')]:
        folder=Path('live')/f'blind-direct{tag}-v2'
        manifest=json.loads((root/folder/'manifest.json').read_text())
        for row,m in zip(json.loads(source.read_text()),manifest,strict=True):
            if tag=='6000':
                j,i=row
                assert m['file']==hashlib.sha256(f'blind6000-{j}-{i}'.encode()).hexdigest()[:24]
                rec=block(i//64,j)[i%64]
                op=set(tags(rec['g']))
                mismatch+=int(('relief' in op)!=any('relief' in k for k in rec['ops']))
            else:
                assert row['sha']==m['sha'] and row['digest']==m['file']
                key,i=row['name'].rsplit('-',1)
                op=set(tags(batch(key)[int(i)]['graph']))
            ops.append(op);paths.append(folder/(m['file']+'.webp'))
    assert len(ops)==3000
    print('Relief label differences',mismatch)
    return {k:np.array([k in o for o in ops]) for k in sorted(set.union(*ops))},paths
