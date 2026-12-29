"""Publish raw timings locally after syncing bridge-bench/*.json from Kalachakra."""
from pathlib import Path
import json
root=Path('bridge-bench')
def read(name):
    return json.loads((root/(name+'.json')).read_text())
def series(name,n):
    return [read(name+str(i)) for i in range(n)]
data={'parity':read('parity'),'baseline':series('paired-decode',6),
      'typed':series('paired-typed',6),'prune':series('prune',8)}
for a,b in zip(data['baseline'],data['typed']):
    assert a['calls']==b['calls']
    for r in (a,b):
        assert 0<r['bridge']<r['total'] and min(r[k] for k in ('compiler','grammar','transport'))>0
p=Path('../../../../../dist/graph-training/rloo/keeper-e10/prune-audit/bridge.json')
p.parent.mkdir(exist_ok=True,parents=True)
p.write_text(json.dumps(data))
