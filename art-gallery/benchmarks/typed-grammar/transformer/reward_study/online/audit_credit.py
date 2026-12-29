"""Paired graph-only credit, plus end-to-end stochastic audit timings."""
import audit_prune as a
from audit_prune import out,torch,Path,json,np,subprocess,time
from grammar_variance_trace import load9,root
from grammar_triple import Triple
from dpp_reward import credit
from number_data import unit
schema=json.loads((root/'schema.json').read_text())
stats=dict(zip(schema['keys'],schema['stats']))
ids={s:i for i,s in enumerate(schema['vocab'])}
def trace(nodes):
 return [(2,unit(t[1],stats[t[0]]),[]) if isinstance(t,list) else (ids[t],0,[]) for t in a.ask(a=nodes,pack=True)]
def measure(k):
 p=Path(a.sources[k])/'eval0'
 rec=json.loads((out/f'check{k}.json').read_text())
 data=np.load(p/'features.npz')
 ix=data['ix'].tolist()
 ts=torch.load(p/'rollout.pt',map_location='cpu',weights_only=False)[0]
 orig=net.graph(ts,ix)
 for r in rec:
  if r.get('check',[False])[0]:
   old=ts[r['i']]
   assert [v[0] for v in old]==[v[0] for v in trace(r['a'])]
   ts[r['i']]=trace(r['final'])
 new=net.graph(ts,ix)
 # Hold all other members fixed. Schur complement of the regularized Gram matrix.
 q=data['q'].astype(float)
 u=.4*np.log(3.5)*np.expm1(-q/.125)/np.expm1(-2)
 def z(x):
  x=x.astype(float);x=x/np.linalg.norm(x,axis=1,keepdims=True)-center
  return x/np.linalg.norm(x,axis=1,keepdims=True)*np.sqrt(np.expm1(u)+.7)[:,None]
 x,y=z(orig),z(new)
 mat=x@x.T+.3*np.eye(len(ix))
 inv=np.linalg.inv(mat)
 b=x@y.T
 cross=inv@b
 after=np.log(np.exp(u)-(b*cross).sum(0)+cross.diagonal()**2/inv.diagonal())
 before=-np.log(inv.diagonal())
 delta=(after-before)*6.649957704612491/3
 for r in rec:r['delta']=float(delta[ix.index(r['i'])])
 a.save(out/f'result{k}.json',rec)
def timing():
 rng=np.random.default_rng(371)
 rows=[r for k in range(3) for r in json.loads((out/f'{k}.json').read_text())]
 times=[]
 with a.Renderer('cuda',microbatch=16,cpu_workers=2,resolution=384) as renderer:
  a.renderer=renderer
  for j in range(9):
   rs=[rows[i] for i in rng.choice(len(rows),32,replace=False)]
   refs=a.batch([r['g'] for r in rs])
   start=time.monotonic()
   pairs=[]
   for r,ref in zip(rs,refs):
    opts=a.ask(a=r['a'])['edits']
    if opts:
     w=np.array([e['d'] for e in opts])
     pairs.append((ref,rng.choice(opts,p=w/w.sum())['g']))
   middle=time.monotonic()
   images=a.batch([g for _,g in pairs])
   ds=[a.diff(t[0],b) for t,b in zip(pairs,images)]
   times.append([len(images),middle-start,time.monotonic()-start])
   print('timing',times[-1])
 a.save(out/'timing.json',times[1:])
with subprocess.Popen(['node','../../../audit_tmp.mjs'],text=True,stdin=-1,stdout=-1) as js:
 a.js=js
 net=Triple.__new__(Triple)
 net.ref=load9()
 net.hidden=type(net.ref).hidden
 net.op=torch.tensor([s.startswith('op/') for s in schema['vocab']],device='cuda')
 x=np.concatenate([np.load(f'kernel-replay-v1/0-{j}.npz')['graph'] for j in range(4)]).astype(float)
 center=(x/np.linalg.norm(x,axis=1,keepdims=True)).mean(0)
 for k in range(3):
  while not (out/f'check{k}.json').exists():time.sleep(5)
  if not (out/f'result{k}.json').exists():measure(k)
 if not (out/'timing.json').exists():timing()
 js.stdin.close()
print('complete')
