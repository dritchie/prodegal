"""Compare against the three actual Fibers drawings on every matched page."""
import numpy as np,json,importlib.util
spec=importlib.util.spec_from_file_location('spatial_echo','spatial-echo.py')
e=importlib.util.module_from_spec(spec)
spec.loader.exec_module(e)
folders=[f'fallowPeers{i}' for i in range(3)]
def lineage(folder,i):
    e.stop()
    return json.loads((e.root/folder/f'{i:02}.json').read_text())['lineage']
for i in range(64):
    peers=[lineage(name,i) for name in folders]
    assert all(n['experiment']=='fibers' and n['control']['key']==481000+2*i for n in peers)
    assert len({n['control']['index'] for n in peers})==3
    drivers={s['id'] for n in peers for s in n['signals']}
    for name in ['fallowOld','fallowNew']:
        assert not {s['id'] for s in lineage(name,i)['signals']}&drivers
rows=np.concatenate([e.features(h) for h in folders])
for name in ['fallowOld','fallowNew']:
    features=e.features(name)
    scores=e.similarities(np.concatenate([features,rows]))[:64,64:].reshape(64,3,64)
    same=scores[np.arange(64),:,np.arange(64)]
    assert same.shape==(64,3)
    print(name,'same page',round(float(np.median(same.max(1))),4),
          'any page',round(float(np.median(scores.max((1,2)))),4))
    print('closest on same page',[(round(float(same[j].max()),3),int(j),int(same[j].argmax())) for j in np.argsort(-same.max(1))[:8]])
    print('closest within construction',sorted([(round(float(x),4),i,j) for i,row in enumerate(e.similarities(features)) for j,x in enumerate(row) if j>i],reverse=True)[:6])
