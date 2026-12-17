import json, sys
from pathlib import Path
import constraints

v=json.loads(Path('data/tokens-v1/vocab.json').read_text())
constraints.setup(v)
bad={}
seen=set()
accepted=set()
total=0
for line in Path('runs/graph15-v1/control/outputs.jsonl').open():
    total+=1
    g=constraints.grammar(v,"--structured" in sys.argv)
    m=next(g)
    ids=json.loads(line)['ids']
    for t in ids[1:]:
        if not m[t]:
            k=(v['names'][t],str(m.nonzero()[0][:4]))
            bad[k]=bad.get(k,0)+1
            break
        if 32<=t<212:seen.add(t)
        m=g.send(t)
    else:
        accepted.update(t for t in ids if 32<=t<212)
print(total,len(seen),len(accepted),sum(bad.values()),sorted(bad.items(),key=lambda x:-x[1])[:5])
if '--structured' not in sys.argv:
    assert not bad and len(accepted)==len(v['ops'])

