"""Load frozen study heads and the training rows from the last historical keeper fit."""
from keeper_versions import versions,root as legacy,read,d,native,FLOOR_REVIEWS,features,predict
import numpy as np
def archived():
    yield from versions(10**9)
    for step in [*('floor-'+str(s) for s in FLOOR_REVIEWS),'direct1750-3620']:
        yield step,legacy/step/'linear.npz',legacy/step/'model.npz'
def history():
    v=read(d/'votes.json')
    hashes=v['hashes'].copy()
    a=features(0,len(hashes),'features',list(map(str,v['viewed'])),hashes)
    parts=[a]
    for step in (250,500,750,1000,2500,1250):
        rows=read(d/('eval2' if step==250 else f'eval{step}')/'predictions.json')
        hashes.extend(r['sha'] for r in rows)
        parts.append(native(step,rows))
    for step in FLOOR_REVIEWS:
        rows=read(d/f'eval-floor{step}/predictions.json')
        h=[r['sha'] for r in rows]
        hashes+=h
        parts.append(features(12,12+len(rows),f'review-features--floor{step}',[f'blind-floor{step}-v2/'+r['digest'] for r in rows],h))
    rows=read(d/'direct1750-3620/plan.json')
    h=read(d/'direct1750-3620/votes.json')['hashes']
    hashes+=h
    parts.append(features(12,12+len(rows),'review-features--direct1750-3620',['blind-direct1750-3620-v2/'+r['digest'] for r in rows],h))
    z=np.load(legacy/'direct1750-3620/split.npz')
    x=np.vstack(parts)[z['mask']]
    match=np.load(legacy/'direct1750-3620/holdout.npz')
    np.testing.assert_allclose(x[z['fold']==0],match['x'])
    return x,z['y'],z['fold'],np.asarray(hashes)[z['mask']]
