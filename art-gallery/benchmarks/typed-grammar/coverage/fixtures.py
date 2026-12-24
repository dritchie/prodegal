"""Run on Endymion from ~/prodegal. No model updates or renderer changes."""
from rl_render import Worker
import json,sys,subprocess,numpy as np
items=json.load(sys.stdin)
examples=items['examples']
p=subprocess.run(['node','src/rloo.rWm79o/evaluate.mjs','rollout'],input=json.dumps(examples)+'\n',text=True,capture_output=True,check=True)
rows=json.loads(p.stdout)
print(json.dumps({'rollout':[[a['stage'],a.get('error','')] for a in rows]}),flush=True)
worker=Worker(384)
try:
 for r in items['tests']:
  result=worker.request([(0,r['graph'])])
  if isinstance(result,str):
   worker.close();v=result[:145]
  else:
   im=result[0].astype(float)
   v=[float(np.abs(im[::12,::12]-np.asarray(r['rgb'])).mean()),float(im.std())]
  print(json.dumps([r['label'],v]),flush=True)
finally:worker.close()
# Select examples by signature coverage, independently of ratings.
counts=[{t for t in r['ids'] if 32<=t<212} if rows[i]['stage']=='ready' else set() for i,r in enumerate(examples)]
need=set(range(32,212))
chosen=[]
while need:
 i=max(range(len(rows)),key=lambda i:(len(need&counts[i]),-len(examples[i]['ids'])))
 assert counts[i]&need
 need-=counts[i]
 chosen.append(i)
try:
 for i in chosen:
  g=rows[i]['graph']
  image=worker.request([(i,g)])
  if isinstance(image,str):
   worker.close()
   image=image[:145]
  else:image=image[0,::12,::12].tolist()
  print(json.dumps(dict(index=i,graph=g,pixels=image)),flush=True)
finally:worker.close()
