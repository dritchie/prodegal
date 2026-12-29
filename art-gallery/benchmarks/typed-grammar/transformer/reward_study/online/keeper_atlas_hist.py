"""Aggregate non-keeper scores by training study. Run after keeper_atlas_score.py --negative."""
from pathlib import Path
import numpy as np,json
from scipy.special import expit
out=Path('../../../../../dist/graph-training/rloo/keeper-e10/keeper-atlas')
scores=np.load('head-bench/nonkeeper-atlas.npz')
idx=[];ids=[];groups=[]
offset=0
for j,key in enumerate(['bench','active','active2','active3']):
    labels=np.load('grammar_bench/split.npz' if not j else f'grammar_{key}/labels.npz')
    used=labels['fold']!=0 if not j else labels['source']!='test'
    keep=used&(labels['y']==0)
    idx.extend(np.flatnonzero(keep)+offset)
    ids.extend(labels['ids'][keep])
    groups.extend([j]*int(keep.sum()))
    offset+=len(used)
assert len(ids)==19212
np.testing.assert_array_equal(scores['ids'],ids)
np.testing.assert_array_equal(scores['index'],idx)
results={}
for j in range(-1,4):
    results[j]={}
    for k in scores.files:
        if k in ('index','ids'):continue
        x=expit(scores[k] if j<0 else scores[k][np.array(groups)==j])
        bins=np.bincount(np.minimum(19,(x*20).astype(int)),minlength=20)
        assert bins.sum()==len(x) and np.isfinite(x).all()
        results[j][k]=dict(n=len(x),bins=bins.tolist(),mean=x.mean(),median=np.median(x))
    print(j,results[j]['base'])
assert all(np.array_equal(results[-1][k]['bins'],np.sum([results[j][k]['bins'] for j in range(4)],axis=0)) for k in results[-1])
(out/'nonkeepers.json').write_text(json.dumps(results,allow_nan=False))
