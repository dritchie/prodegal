"""Count independent source expressions separately from occurrences in the favorites."""
from collections import Counter
from pathlib import Path
import json
rows=json.load(open('favorite-study/20270101/index.json'))
found=[]
def walk(d,i,k=None,p=None):
 if type(d)==list:
  for x in d:walk(x,i,k,p)
 if type(d)!=dict:return
 if d.get('op')=='shapes' and k=='mask':
  found.append((i,d.get('shape'),d.get('profile'),json.dumps(d,sort_keys=True),p.get('treatment',p.get('kind',p.get('method'))),(p.get('field') or {}).get('op')))
 for key,v in d.items():
  if key not in ('lineage','audit','colorPalette','descriptors'):walk(v,i,key,d)
for i,r in enumerate(rows):walk(r['g'],i)
print('Occurrences, drawings, unique expressions, collections',len(found),len(set(t[0] for t in found)),len(set(t[3] for t in found)),len({rows[t[0]]['collection'] for t in found}))
print(Counter((t[1],t[2],t[4],t[5])for t in found).most_common(8))
print('Direct masks',[(next(t[0] for t in found if t[3]==k),n,k[:164]) for k,n in Counter(t[3] for t in found).most_common(6)])
g=json.load(open('../../dist/atelier/runs/references/forest.json'))
print('Shapes in keepers',Counter((n['params'].get('shape'),n['params'].get('profile')) for l in g for n in l if n['form']=='shapes'))
print('Outputs',Counter((n['form'],k) for l in g for n in l for k,v in n['inputs'].items() if v.split('.')[0].isdigit() and l[int(v.split('.')[0])]['form']=='shapes').most_common(16))
