"""Relative tier judgments for four images. No order is inferred within a tie."""
from itertools import combinations
import numpy as np

TIE_WEIGHT=.25
SET_WEIGHT=5.  # Keep regularization on the scale of the original five comparisons.

def parse_tiers(ballot,manifest,study):
    if ballot['study']!=study or len(ballot['votes'])!=len(manifest):
        raise ValueError('Wrong study or incomplete export')
    pairs=[];targets=[];weights=[];keepers=[]
    for i,(g,v) in enumerate(zip(manifest,ballot['votes'],strict=True)):
        if v['group']!=i+1 or v['images']!=g['images'] or v['family']!=g['family']:
            raise ValueError(f'Wrong images or order in group {i+1}')
        t=v['tiers']
        if v['reason'] is not None:
            if v['reason'] not in ('similar','mismatch','skip','reject') or t is not None or v['keepers']:
                raise ValueError('Invalid abstention')
            continue
        if not isinstance(t,list) or len(t)!=4 or any(type(k)!=int or not 1<=k<=4 for k in t):
            raise ValueError('Expected four tier numbers in 1..4')
        top=[j for j,k in enumerate(t) if g['askKeep'] and (g.get('keeperScope')=='all' or k==min(t))]
        for j,a in zip(top,v['keepers'],strict=True):
            if a['image']!=g['images'][j] or (a['keep'] is not None and type(a['keep'])!=bool):
                raise ValueError('Keeper answer must refer to the requested image')
            if a['keep'] is not None:keepers.append((4*i+j,int(a['keep'])))
        group=[];y=[]
        for a,b in combinations(range(4),2):
            if t[a]>t[b]:a,b=b,a
            group.append((4*i+a,4*i+b))
            y.append(.5 if t[a]==t[b] else 1.)
        w=np.where(np.array(y)==.5,TIE_WEIGHT,1.)
        pairs.append(group);targets.append(y);weights.append(SET_WEIGHT*w/w.sum())
    return np.array(pairs,dtype=int).reshape(-1,6,2),np.array(targets).reshape(-1,6),np.array(weights).reshape(-1,6),np.array(keepers,dtype=int).reshape(-1,2)

def fit_tiers(x,groups,targets,weights,l2=1.):
    """Minimize weighted Bradley–Terry cross entropy plus L2 from zero."""
    a,b=groups.reshape(-1,2).T
    z=x[a]-x[b]
    y,wt=targets.ravel(),weights.ravel()
    if not len(y) or not np.any(y==1):raise ValueError('No strict preferences')
    w=np.zeros(x.shape[1])
    design=z*np.sqrt(wt[:,None])
    rate=1/(l2+.25*np.linalg.norm(design@design.T))
    for _ in range(10000):
        p=np.exp(-np.logaddexp(0,-(z@w)))
        grad=l2*w+z.T@(wt*(p-y))
        if np.linalg.norm(grad)<1e-7:return w
        w-=rate*grad
    raise ArithmeticError('Tier fit did not converge')
