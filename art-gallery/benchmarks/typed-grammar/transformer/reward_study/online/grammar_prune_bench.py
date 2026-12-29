"""Replay matched edits. Run from keeper12088 with the audit scripts and outputs present."""
import json,subprocess,time,random
from pathlib import Path
from collections import defaultdict
import audit_prune as a
from grammar_pruning import proposals,select
out=Path('bridge-bench')
out.mkdir(exist_ok=True)
script=Path('../../../prune_one.mjs')
script.write_text("""import {compile} from '../language/compile.mjs'
import {forms} from '../language/spec.mjs'
import {createInterface} from 'node:readline'
console.log(JSON.stringify(Object.fromEntries(Object.entries(forms).map(([k,v])=>[k,v.optional]))))
for await(const line of createInterface({input:process.stdin})){
 const a=JSON.parse(line)
 try{console.log(JSON.stringify(compile(a)))}catch{console.log('null')}
}""")
samples=[json.loads((a.out/f'{k}.json').read_text()) for k in range(3)]
def compile_one(nodes):
 global calls
 calls+=1
 js.stdin.write(json.dumps(nodes,separators=(',',':'))+'\n');js.stdin.flush()
 return json.loads(js.stdout.readline())
def prior(k):
 c=defaultdict(lambda:[1,4])
 for j,rows in enumerate(samples):
  if j==k:continue
  for r in rows:
   for label,_,hit,*_ in r.get('tests',[]):c[label][0]+=int(hit);c[label][1]+=1
 return {k:h/n for k,(h,n) in c.items()}
priors=list(map(prior,range(3)))
def old(batch):
 return [a.ask(a=r['a'])['edits'] for k,r in batch]
def chosen(batch,rng):
 return [select(r['a'],optional,rng,priors[k],compile_one) for k,r in batch]
def check():
 count=0
 for group in samples:
  for r in group:
   expected=a.ask(a=r['a'])['edits']
   actual=[]
   for e in proposals(r['a'],optional):
    g=compile_one(e['a'])
    if g is not None:actual.append(dict(e,g=g))
   assert actual==expected,(r['i'],[v['label'] for v in actual],[v['label'] for v in expected])
   count+=len(actual)
 print('matched',count)
 assert count==2227
 a.save(out/'parity.json',dict(edits=count))
def bench():
 rows=[(k,r) for k,group in enumerate(samples) for r in group]
 global calls
 for j in range(-1,8):
  p=out/f'prune{j}.json'
  if p.exists():continue
  batch=random.Random(101+j).sample(rows,32)
  refs=a.batch([r['g'] for k,r in batch])
  calls=0
  times={}
  for mode in (['old','new'] if j%2 else ['new','old']):
   start=time.perf_counter()
   if mode=='new':picks=chosen(batch,random.Random(982+j))
   else:options=old(batch)
   times[mode]=time.perf_counter()-start
  assert all(e in opts if e else not opts for e,opts in zip(picks,options))
  cases=[(ref,e['g']) for ref,e in zip(refs,picks) if e]
  start=time.perf_counter()
  results=a.batch([g for _,g in cases])
  checks=[a.diff(ref,b) for (ref,_),b in zip(cases,results)]
  times.update(render=time.perf_counter()-start,calls=calls,n=len(cases))
  print(j,times)
  if j>=0:a.save(p,times)
calls=0
with subprocess.Popen(['node',script],text=True,stdin=-1,stdout=-1) as js,subprocess.Popen(['node','../../../audit_tmp.mjs'],text=True,stdin=-1,stdout=-1) as legacy:
 a.js=legacy
 optional=json.loads(js.stdout.readline())
 if not (out/'parity.json').exists():check()
 with a.Renderer('cuda',microbatch=16,cpu_workers=2,resolution=384) as renderer:
  a.renderer=renderer
  bench()
 js.stdin.close();legacy.stdin.close()
print('complete')
