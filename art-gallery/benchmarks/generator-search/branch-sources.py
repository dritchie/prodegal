"""Count uses separately from independent source seeds. No private records are published."""
from collections import Counter,defaultdict
import json
from pathlib import Path
rows=json.loads(Path('favorite-study/20270101/index.json').read_text())
nodes=defaultdict(list)
def visit(x,i,trail=()):
 if isinstance(x,list):
  for child in x:visit(child,i,trail)
 if isinstance(x,dict):
  op=x.get('op') or x.get('treatment') or x.get('method')
  if op in ('branches','fracture','growth','traceFlow','tiles','physarum','shapes','deposition'):
   nodes[op].append((i,trail,x))
  for k,z in x.items():
   if k in ('descriptors','lineage','audit','colorPalette'):continue
   if isinstance(z,(list,dict)):visit(z,i,trail+((op+'/'+k,) if op else ()))
for i,r in enumerate(rows):visit(r['g'],i)
for k,z in nodes.items():
 ids=sorted({i for i,p,x in z})
 print(k,len(ids),len({rows[i]['collection'] for i in ids}),len(set(x.get('seed') for i,p,x in z)), ids[:22])
 print(Counter((p[-1] if p else '',x.get('channel')) for i,p,x in z).most_common(5))
branches=nodes['branches']
by_channel=defaultdict(set)
by_route=defaultdict(set)
for i,path,node in branches:
 by_channel[node['channel']].add(i)
 by_route[path].add(i)
print('Works by branch channel', {k:len(v) for k,v in by_channel.items()})
print('Branch inputs by route', [(list(k),sorted(v)) for k,v in by_route.items()])
r=Path('../../dist/atelier/runs/references')
bank=json.loads((r/'forest.json').read_text())
src=[(i,j,n,g) for i,g in enumerate(bank) for j,n in enumerate(g) if n['form']=='branches']
print('branches',len(src),'different graphs',len({i for i,_,_,_ in src}))
print(Counter((str(n['params'].get('maxChildren')),tuple(sorted(n['inputs']))) for _,_,n,_ in src).most_common(12))
print(Counter((z['form'],k) for i,j,n,g in src for z in g for k,inlet in z['inputs'].items() if str(inlet).split('.')[0]==str(j)).most_common(14))
