"""Build the local pruning gallery and exact one/two-probe sampling expectations."""
from pathlib import Path
import json,shutil,numpy as np
root=Path('prune-audit')
dest=Path('../../../../../dist/graph-training/rloo/keeper-e10/prune-audit')
dest.mkdir(exist_ok=True)
def trials(tests,mode):
 if not tests:return [0]*4
 d=np.array([x[1] for x in tests],float)
 h=np.array([x[2] for x in tests],float)
 w=d**mode
 idx=np.argsort(-d,kind='stable')
 def sample(p):
  one=p@h
  two=one
  saved=p@(d*h)
  best=saved
  if len(p)>1:
   for i,x in enumerate(p):
    if x==0 or x>=1:continue
    q=p.copy();q[i]=0;q/=q.sum()
    two+=x*(1-h[i])*(q@h)
    best+=x*(q@np.maximum(0,d*h-d[i]*h[i]))
  return [one,two,saved,best]
 if mode==2:
  return [h[idx[0]],max(h[idx[:2]]),d[idx[0]]*h[idx[0]],max((d*h)[idx[:2]])]
 return sample(w/w.sum())
def mean(x):return float(np.mean(x))
rows=[]
for k in range(3):
 rec=json.loads((root/f'result{k}.json').read_text())
 for r in rec:
  a=r['a'];b=r.get('final',a)
  t=r.get('tests',[])
  check=r.get('check',[False,None,None])
  row=dict(k=k,i=r['i'],q=r['q'],reward=r['reward'],n=len(a),d=len(a)-len(b),ok=check[0],check=check,
      delta=r['delta'],steps=r.get('accepted',[]),ops=[dict(form=x['form'],inputs=x['inputs']) for x in a],
      final=[dict(form=x['form'],inputs=x['inputs']) for x in b],tries=len(t),errors=sum(x[3] is None for x in t),
      probes=[trials(t,m) for m in range(3)])
  rows.append(row)
  if 'after' in r and check[1]!=None:
   for side,g in enumerate(['g','after']):
    name=f"{k}-{r['i']}-{side}"
    shutil.copy(root/(name+'.webp'),dest)
    (dest/(name+'.json')).write_text(json.dumps(r[g]))
for k in range(4):
 rs=[r for r in rows if k==3 or r['k']==k]
 accepted=[r for r in rs if r['ok']]
 print(k,'n,384,900,exact,multi,branch,nodes,removed,tests,errors',len(rs),sum(r['d']>0 for r in rs),len(accepted),sum(r['check'][1]==0 for r in accepted),sum(r['d']>=2 for r in accepted),sum(any(s[1]>=2 for s in r['steps']) for r in accepted),sum(r['n'] for r in rs),sum(r['d'] for r in accepted),sum(r['tries'] for r in rs),sum(r['errors'] for r in rs))
 for metric in ['q','reward']:
  ss=sorted(rs,key=lambda r:r[metric])
  print(metric,[(sum(r['ok'] for r in g),sum(r['d'] for r in g if r['ok']),sum(r['n'] for r in g)) for g in [ss[:len(ss)//4],ss[-len(ss)//4:]]])
 delta=[r['delta'] for r in accepted]
 print('delta mean,abs,positive',mean(delta),mean(np.abs(delta)),sum(x>0 for x in delta))
 for mode in range(3):
  print(mode,np.round(np.mean([r['probes'][mode] for r in rs if r['d']],0),3))
print('times',np.median(json.loads((root/'timing.json').read_text()),0))
(dest/'data.json').write_text(json.dumps(rows))
