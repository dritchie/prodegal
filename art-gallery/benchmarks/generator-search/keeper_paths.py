"""Describe connected 1–3 node paths in voted training graphs, excluding holdouts."""
from keeper_data import votes,atlas,dist
import collections,re,json
import numpy as np
def features(g):
 paths=set()
 seen=set()
 def visit(i,tail=()):
  node=g[i]
  chain=(node['form'],)+tail
  paths.add(chain)
  if len(chain)==3:return
  for link in node['inputs'].values():
   if isinstance(link,str) and re.match(r'^\d+\.',link):
    src=int(link.split('.')[0])
    assert src<i
    visit(src,chain)
    if src not in seen:
     seen.add(src)
     visit(src)
 visit(len(g)-1)
 return paths,len(seen)+1
counts=collections.defaultdict(collections.Counter)
examples=collections.defaultdict(list)
atlas_id={(r['study'],r['id']):r['sha'] for r in atlas}
for j,source,keep,r in votes():
  paths,n=features(r['graph'])
  key=(j,source,int(np.searchsorted([4,7,12,20,32],n)),keep)
  if keep:
   for path in paths:
    samples=examples[path]
    if not any(s[0]==j for s in samples):samples.append([j,atlas_id[j,r['id']]])
  counts[key].update(paths)
  counts[key][()]+=1
pos=[k for k in counts if k[-1]]
N=sum(counts[k][()] for k in pos)
neg=sum(c[()] for k,c in counts.items() if not k[-1])
out=[]
for path in set().union(*counts.values()):
 hit=sum(counts[k][path] for k in pos)
 if hit<20 or not path:continue
 actual=[0]*4;expected=[0]*4
 for k in pos:
  c=counts[k];b=counts[k[:-1]+(0,)]
  assert b[()]
  actual[k[0]]+=c[path]
  expected[k[0]]+=c[()]*b[path]/b[()]
 exp=sum(expected)
 # Compare within graphs already containing the destination operation.
 conditional=0;support=0
 for k in pos:
  c=counts[k];b=counts[k[:-1]+(0,)]
  total=b[(path[-1],)]
  if total:
   conditional+=c[(path[-1],)]*b[path]/total
   support+=c[path]
 out.append(dict(path=list(path),conditional=round(conditional,2),support=support,examples=examples[path],keepers=hit,expected=round(exp,2),studies=sum(a>b for a,b in zip(actual,expected)),actual=actual,matched=[round(e,2) for e in expected]))
out.sort(key=lambda r:(r['expected']-r['keepers'],r['path']))
p=dist/'atelier/runs/paths.json'
p.with_suffix('.tmp').write_text(json.dumps(dict(keepers=N,others=neg,paths=out)))
p.with_suffix('.tmp').replace(p)
print(N,neg)
for n in [1,2,3]:
 for r in [x for x in out if len(x['path'])==n][:12]:print(r['keepers'],r['expected'],r['studies'],' > '.join(r['path']))
