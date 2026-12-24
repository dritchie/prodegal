"""Replay encoded fixtures against the exact constrained sampler on Endymion."""
import json,sys,collections
from pathlib import Path
sys.path.insert(0,'coverage/cache/runs/keeper-res.RrZg28')
import constraints as c
v=json.load(open('../../dist/graph-tokens/vocab.json'))
c.setup(v,'coverage/cache/runs/graph15-v1/ports.json','coverage/cache/data/tokens-v1/schema.json')
data=json.load(open('coverage/cache/editor.json'))
for r in data['probes']:
 if 'ids' not in r:continue
 ids=r.pop('ids')
 g=c.grammar(v)
 legal=next(g)
 for j,t in enumerate(ids[1:],1):
  if not legal[t]:
   r.update(stage='constraint',reason=f"Token {j} ({v['names'][t]}) after {v['names'][ids[j-1]]}")
   break
  legal=g.send(t)
 else:r.update(stage='passed')
for group in ['review','random']:
 a=[r for r in data['probes'] if r['label']==group]
 print(group,len(a),collections.Counter(x['stage'] for x in a),collections.Counter(x.get('reason','') for x in a).most_common(4))
print(data['probes'][:11])
Path('coverage/cache/masked.json').write_text(json.dumps(data))
