"""Compare positions and functions in connected graphs, matching studies, sources and size."""
from collections import defaultdict, Counter
from keeper_data import votes, atlas, dist
import json
from bisect import bisect_left
root=dist/'atelier/runs'
def classify(forms):
 out=set()
 for f in forms:
  parts=f.split('/')
  if parts[0]=='post':out.add('after painting')
  if parts[0]=='hybrid':out.add('whole programs')
  if 'transform' in parts or 'symmetry' in parts:out.add('coordinate map')
  if parts[0] in ('post','stage') and parts[1]=='transform':out.add('map on paint')
  if parts[0] in ('post','stage') and parts[1]=='deform':out.add('deform paint')
  if parts[0] in ('symmetry','transform'):out.add('map in field')
  if f in ('post/relief','post/glaze','post/iridescent'):out.add('post material')
  if f in ('post/transform/dihedral','post/transform/wallpaper'):out.add('post repeat')
  if f in ('relief','fold','fluid','advect','curl','normalize','composite','traceFlow','constant','solidColor','post/relief','hybrid/shade','hybrid/multiscale','hybrid/relief','deposition','distanceTransform','gabor','ridge','growth'):out.add(f)
 if 'fold' in out and 'relief' in out:out.add('fold with relief')
 return out
def describe(g):
 reach=set();reads=Counter()
 def visit(i):
  if i in reach:return
  reach.add(i)
  for v in g[i]['inputs'].values():
   if v.startswith('@'):continue
   j=int(v.split('.')[0]);assert j<i
   reads[j]+=1
   visit(j)
 visit(len(g)-1)
 fs=[g[i]['form'] for i in sorted(reach)]
 out=classify(fs)
 if any(v>1 for v in reads.values()):out.add('fan-out')
 if any(v.startswith('@') for i in reach for v in g[i]['inputs'].values()):out.add('implicit channel')
 if 'solidColor' in fs and 'composite' in fs:out.add('solid with composite')
 if 'hybrid' in g[-1]['form']:out.add('hybrid at end')
 if g[-1]['form']=='art':out.add('unprocessed root')
 if len([f for f in fs if f.startswith('post/')])>=3:out.add('three post stages')
 for i in reach:
  n=g[i];f=n['form']
  if f.startswith('post/') and len(n['inputs'])>1:out.add('conditioned post')
  if f.startswith('hybrid/'):
   if n['params'].get('stack'):out.add('hybrid stack')
   for k in ['a','b']:
    j=int(n['inputs'][k].split('.')[0])
    while g[j]['form'].startswith('post/'):j=int(g[j]['inputs']['base'].split('.')[0])
    if g[j]['form']!='art':continue
    j=int(g[j]['inputs']['color'].split('.')[0])
    if g[j]['form']=='relief':out.add('relief on '+('B' if (k=='b')^n['params']['reverse'] else 'A'))
  if f in ('applyPalette','relief','iridescent','glaze'):
   x=n['inputs']['field']
   if x.startswith('@'):continue
   prev=g[int(x.split('.')[0])]['form']
   if prev in ('fold','traceFlow','gabor','ridge','distanceTransform','fluid','growth','deposition','cells','gyroid','physarum'):out.add(prev+' into paint')
   if prev in ('fold','traceFlow','gabor','ridge') and f=='relief':out.add(prev+' into relief')
 return out,len(reach)
C=defaultdict(Counter);examples=defaultdict(list);uids={(r['study'],r['id']):r['sha'] for r in atlas}
for j,source,keep,r in votes():
 out,n=describe(r['graph'])
 c=C[j,source,bisect_left([4,7,12,20,32],n),keep]
 c.update(out);c['total']+=1
 if keep:
  for tag in out:
   if not any(a==j for a,b in examples[tag]):examples[tag].append([j,uids[j,r['id']]])
pos=[k for k in C if k[-1]]
assert sum(C[k]['total'] for k in pos)==len(atlas)
totals=Counter();modes=defaultdict(Counter);by_map=defaultdict(Counter);novel=[]
check=defaultdict(Counter)
for v in range(1333,1347):
 review=json.loads((root/str(v)/'review.json').read_text())
 for i in range(64):
  g=json.loads((root/f'{v}/{i:02}.json').read_text())['lineage']
  fs=g['forms'];flags=classify(fs);totals.update(flags if v<=1342 else set())
  kind=next(f for f in reversed(fs) if f in ('advect','traceFlow')) if g.get('current') else 'collage' if g.get('collage') else 'free'
  flag='mapped' if 'coordinate map' in flags else 'other'
  for bucket in ((modes[kind],by_map[flag]) if v<=1342 else (check[kind],check[flag])):
   bucket.update(dict(total=1,strong=int(i in review['strong']),novel=int(i in review['novel'])))
  if i in review['novel']:novel.append([v,i,kind])
table=[]
available=classify([n['form'] for g in json.load(open(root/'references/forest.json')) for n in g])
for tag in sorted(examples):
 obs=[0]*4;exp=[0.]*4
 for k in pos:
  c=C[k];ref=C[k[:-1]+(0,)];assert ref['total']
  obs[k[0]]+=c[tag]
  exp[k[0]]+=ref[tag]/ref['total']*c['total']
 row=dict(name=tag,keepers=sum(obs),expected=round(sum(exp),1),studies=sum(a>b for a,b in zip(obs,exp)),forest=totals[tag] if tag in available else None,examples=examples[tag])
 table.append(row)
 print(tag,sum(obs),row['expected'],row['studies'],row['forest'])
p=root/'roles.json'
p.with_suffix('.part').write_text(json.dumps(dict(table=table,check=check,modes=modes,by_map=by_map,novel=novel,others=sum(c['total'] for k,c in C.items() if not k[-1]))))
p.with_suffix('.part').replace(p)
