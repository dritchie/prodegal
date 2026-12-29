"""Compare edit selection at 384. Each operation prior excludes the entire test checkpoint."""
from collections import defaultdict
from pathlib import Path
import json,numpy as np
p=Path('prune-audit')
data=[json.loads((p/f'{k}.json').read_text()) for k in range(3)]
obs=defaultdict(list)
for k,rs in enumerate(data):
 counts=defaultdict(lambda:np.array([1.,4.]))
 for j,train in enumerate(data):
  if j==k:continue
  for r in train:
   for label,_,hit,*_ in r.get('tests',[]):counts[label]+=[hit,1]
 for r in rs:
  tests=r.get('tests',[])
  if not r.get('accepted'):continue
  d=np.array([x[1] for x in tests])
  h=np.array([x[2] for x in tests])
  p0=np.array([counts[x[0]][0]/counts[x[0]][1] for x in tests])
  for name,value in [('size',d),('prior',p0),('prior x size',p0*d),('prior x sqrt',p0*np.sqrt(d))]:
   order=np.argsort(-value,kind='stable')
   z=h[order]*d[order]
   obs[name].append([z[0]>0,z[:2].max()>0,z[0],z[:2].max(),h[order[0]] and z[0]>=2,(z[:2]>=2).any(),(z>=2).any()])
for k,v in obs.items():print(k,np.mean(v,0).round(3),np.sum(v,0))
