"""Run from keeper12088 under portable/watch.py. Only reads archived rollout batches."""
import sys,json,time,gzip,subprocess
from pathlib import Path
sys.path[:0]=['packages',str(Path('../../../../renderer').resolve())]
import numpy as np,torch
from PIL import Image
from renderer import Renderer
from grammar_pilot_guard import guard_palette
guard_palette()
torch.set_num_threads(2)
out=Path('prune-audit')
out.mkdir(exist_ok=True)
sources=['pilot250/initial','continuous9/6000/reuse','triple9/6750/reuse']
def save(p,data):
 t=p.with_suffix('.tmp');t.write_text(json.dumps(data));t.replace(p)
def ask(**kw):
 js.stdin.write(json.dumps(kw)+'\n');js.stdin.flush()
 return json.loads(js.stdout.readline())
def render(gs):
 if not gs:return []
 try:
  b,_=renderer.render(gs)
  return list(b.permute(0,2,3,1).cpu().numpy())
 except Exception as e:
  if 'device-side' in str(e) or 'illegal memory' in str(e):raise
  if len(gs)==1:
   print('skip',str(e)[:100]);return [None]
  n=len(gs)//2
  return render(gs[:n])+render(gs[n:])
def diff(a,b):
 if a is None or b is None:return [False,None,None]
 rms=float(np.sqrt(np.mean((a.astype('f')-b)**2))/255)
 if rms==0 or rms>.02:return [rms==0,rms,1 if rms==0 else None]
 def blocks(im):
  y=np.einsum('ijk,k->ij',im,[.2126,.7152,.0722])
  h=len(y)
  if h%8:y=np.pad(y,((0,-h%8),(0,-h%8)),constant_values=np.nan)
  return y.reshape(len(y)//8,8,-1,8).transpose(0,2,1,3).reshape(-1,64)
 x,y=blocks(a),blocks(b)
 m,n=np.nanmean(x,1),np.nanmean(y,1)
 u,v=x-m[:,None],y-n[:,None]
 s=float(np.average((2*m*n+6.5025)/(m*m+n*n+6.5025)*(2*np.nanmean(u*v,1)+58.5225)/(np.nanmean(u*u+v*v,1)+58.5225),weights=np.isfinite(x).sum(1)))
 return [rms<=.01 or s>=.975,rms,s]
def batch(gs):
 return sum([render(gs[j:j+16]) for j in range(0,len(gs),16)],[])
def audit(k):
 p=Path(sources[k])/'eval0'
 rows=json.load(gzip.open(p/'rows.gz'))
 traces=torch.load(p/'rollout.pt',map_location='cpu',weights_only=False)[0]
 records=[]
 for i,r in enumerate(rows):
  if 'q' not in r:continue
  x=ask(trace=[v[:2] for v in traces[i]])
  assert x['g']==r['g'],(k,i)
  records.append(dict(i=i,q=r['q'],reward=r['reward'],**x))
  if len(records)==64:break
 refs=batch([r['g'] for r in records])
 assert all(x is not None for x in refs)
 for depth in range(100):
  tests=[(i,e) for i,r in enumerate(records) for e in r.pop('edits',[])]
  if not tests:break
  tick=time.monotonic()
  passed={}
  for j in range(0,len(tests),16):
   sub=tests[j:j+16]
   for (i,e),b in zip(sub,render([e['g'] for _,e in sub])):
    d=diff(refs[i],b)
    if depth==0:records[i].setdefault('tests',[]).append([e['label'],e['d'],*d])
    if d[0]:passed.setdefault(i,[]).append((e,d))
  print(k,depth,len(tests),len(passed),time.monotonic()-tick)
  for i,options in passed.items():
   e,d=max(options,key=lambda z:(z[0]['d'],-z[1][1]))
   r=records[i]
   r.setdefault('accepted',[]).append([e['label'],e['d'],*d])
   r.update(final=e['a'],after=e['g'],edits=ask(a=e['a'])['edits'])
 else:raise RuntimeError('nonterminating')
 save(out/f'{k}.json',records)
def verify(k):
 records=json.loads((out/f'{k}.json').read_text())
 for r in records:
  if 'after' not in r:continue
  a,b=render([r['g'],r['after']])
  r['check']=diff(a,b)
  if a is not None and b is not None:
   for side,x in enumerate([a,b]):Image.fromarray(x).save(out/f"{k}-{r['i']}-{side}.webp",lossless=True,method=1)
 save(out/f'check{k}.json',records)
def instrument():
 # Keep the frozen codec and sampler untouched.
 portable=Path('../../..')
 prefix=(portable/'numbers.mjs').read_text().split('let pool,ids,keys')[0]
 assert 'function pack(' in prefix
 (portable/'audit_tmp.mjs').write_text(prefix+Path('audit_edits.mjs').read_text())
 Path('reason-schema.json').write_bytes(Path('../../training/mixture-v1/schema.json').read_bytes())

if __name__=='__main__':
 instrument()
 with subprocess.Popen(['node','../../../audit_tmp.mjs'],text=True,stdin=-1,stdout=-1) as js:
  with Renderer('cuda',microbatch=16,cpu_workers=3,resolution=384) as renderer:
   for k in range(3):
    if not (out/f'{k}.json').exists():audit(k)
  with Renderer('cuda',microbatch=2,cpu_workers=2,resolution=900) as renderer:
   for k in range(3):
    if not (out/f'check{k}.json').exists():verify(k)
  js.stdin.close()
 print('complete')
