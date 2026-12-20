"""Validate training-only votes. Merge once when staging the next RL block."""
import hashlib,json,sys
from pathlib import Path
import numpy as np
from tiers import parse_tiers,fit_tiers

d=Path('online/keeper750')
out=Path('../../../../dist/graph-training/rloo/online-keeper750')

def paths(step):
    assert step in (750,1000,1250)
    return d.parent/f'keeper{step}',out.parent/f'online-keeper{step}'

def validate(export,step=750):
    d,out=paths(step)
    manifest=json.loads((out/'groups.json').read_text())
    g,y,w,k=parse_tiers(export,manifest,f'prodegal-online-round-keeper{step}-tiers-v1')
    z=np.load(d/'full_features.npz')
    keys=[Path(key).name for m in manifest for key in m['images']]
    assert len(set(keys))==(80 if step==1250 else 40) and keys==list(z['keys'])
    assert list(z['hashes'])==[v for m in manifest for v in m['detailHashes']]==[
        hashlib.sha256((out/'detail'/(key+'.webp')).read_bytes()).hexdigest() for key in keys]
    frozen=np.load(d/'predictions.npz')['review']
    assert np.allclose(z['x']@np.load(f'online/blind{step}/refit.npz')['weight'],frozen)
    return z['x'],g,y,w,k

def combine(h,export,step=750):
    x,g,y,w,k=validate(export,step)
    n=len(h['x'])
    assert n=={750:800,1000:1000,1250:1200}[step] and h['l2']==.125
    if not len(g):return dict(h)
    merged=dict(x=np.vstack([h['x'],x]),groups=np.concatenate([h['groups'],g+n]),
                targets=np.vstack([h['targets'],y]),weights=np.vstack([h['weights'],w]),
                keep=np.vstack([h['keep'],k+[n,0]]),l2=float(h['l2']))
    merged['weight']=fit_tiers(*(merged[key] for key in ('x','groups','targets','weights','l2')))
    return merged

def stage_prior(folder):
    step=int(folder.name.removeprefix('fresh'))-250
    d,_=paths(step)
    base=np.load('online/adaptive750/refit.npz' if step==750 else f'online/blind{step}/refit.npz')
    votes=d/'votes.json'
    h=combine(base,json.loads(votes.read_text()),step) if votes.exists() else dict(base)
    path=folder/'prior.npz'
    if path.exists():
        saved=np.load(path)
        if any(not np.array_equal(saved[k],v) for k,v in h.items()):
            raise ValueError('Training prior already staged with different votes')
    else:np.savez(path,**h)
    return h

if __name__=='__main__':
    p=Path(sys.argv[1]) if len(sys.argv)>1 else Path.home()/'Downloads/artwork-round-keeper750-tiers-10.json'
    export=json.loads(p.read_text())
    step=int(export['study'].split('keeper')[1].split('-')[0])
    folder,_=paths(step)
    _,g,y,_,k=validate(export,step)
    print(len(g),'ranked sets,',int((y==1).sum()),'strict pairs,',k[:,1].sum(),'keepers')
    if step==1250:
        from keeper_challenge import summarize
        plan=json.loads((folder/'plan.json').read_text())
        print(summarize([dict(kinds=[r['kind'] for r in group],tiers=v['tiers'])
                         for group,v in zip(plan,export['votes'],strict=True)]))
    if '--check' not in sys.argv:
        if Path(f'online/fresh{step+250}/prior.npz').exists():raise ValueError('Next head already staged')
        (folder/'votes.json').write_text(json.dumps(export))
