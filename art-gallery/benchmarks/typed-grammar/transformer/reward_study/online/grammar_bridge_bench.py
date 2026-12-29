"""Measure blocking Node time on actual FP32 epoch-9 batches, without touching training."""
import sys,inspect,subprocess,time,json
from pathlib import Path
sys.path.insert(0,'packages')
from grammar_reuse_fp import enable_fp32
from grammar_variance_trace import ev,load9,root,SimpleNamespace,torch
out=Path('bridge-bench')
out.mkdir(exist_ok=True)
retain='--retain' in sys.argv
paired='--paired' in sys.argv
candidate=Path('../../../numbers_audit.mjs')
src=(candidate if (retain or paired) and candidate.exists() else Path('../../../numbers.mjs')).read_text()
assert src.count('g:compile(value)')==1
src=src.replace('g:compile(value)','g:timedCompile(value)').replace(' const r=JSON.parse(line)', ''' const r=JSON.parse(line)
 if(r.metrics){emit([compileMs,workMs]);compileMs=workMs=0;continue}''')
src=src.replace('const emit=x=>console.log(JSON.stringify(x))','''let compileMs=0,workMs=0,start
function timedCompile(value){
 const t=performance.now()
 try{return compile(value)}finally{compileMs+=performance.now()-t}
}
const emit=x=>{workMs+=performance.now()-start;console.log(JSON.stringify(x))}''').replace(' const r=JSON.parse(line)',' start=performance.now();const r=JSON.parse(line)')
worker=Path('../../../measure_bridge.mjs')
worker.write_text(src)
enable_fp32()
model=load9()
schema=json.loads((root/'schema.json').read_bytes())
data=SimpleNamespace(schema=schema,vocab=schema['vocab'])
exec(inspect.getsource(ev.generate).replace("dtype=torch.bfloat16 if dev.type=='cuda' else torch.float32","dtype=torch.float32"),ev.__dict__)
ask=ev.ask
def timed(proc,row):
 global wait,calls
 t=time.perf_counter()
 if retain and 'init' in row:row['retainNodes']=True
 res=ask(proc,row)
 wait+=time.perf_counter()-t;calls+=1
 return res
ev.ask=timed
with subprocess.Popen(['node',worker],text=True,stdin=-1,stdout=-1) as js:
 for j,flag in ([(j,flag) for j in range(-1,6) for flag in ([True,False] if j%2 else [False,True])] if paired else [(i,retain) for i in range(-1,6)]):
  retain=flag
  path=out/(('paired-' if paired else '')+('typed' if retain else 'decode')+str(j)+'.json')
  if j>=0 and path.exists():continue
  ask(js,dict(metrics=True))
  torch.manual_seed(932501+j)
  calls=wait=0
  torch.cuda.synchronize()
  start=time.perf_counter()
  rows=ev.generate(model,data,js,128,2560)
  torch.cuda.synchronize()
  total=time.perf_counter()-start
  comp,work=ask(js,dict(metrics=True))
  assert sum('g' in r for r in rows)>110 and 0<comp<=work
  result=dict(batch=j,calls=calls,total=total,bridge=wait,compiler=comp/1000,grammar=(work-comp)/1000,transport=wait-work/1000)
  if retain:
   from grammar_pruning import select
   import random
   rng=random.Random(j)
   optional=ask(js,dict(pruningSchema=True))
   valid=[r for r in rows if 'g' in r]
   assert all([v['form'] for v in r['typed']]==r['ops'] for r in valid)
   t=time.perf_counter()
   edits=[select(r['typed'],optional,rng,{},lambda nodes:ask(js,dict(pruningEdit=nodes))) for r in rng.sample(valid,32)]
   result.update(select=time.perf_counter()-t,selected=sum(e is not None for e in edits))
   assert all(ask(js,dict(pruningEdit=r['typed']))==r['g'] for r in valid)
   result.update(matched=len(valid))
  print(result)
  if j>=0:
   tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(result));tmp.replace(path)
 js.stdin.close()
print('complete')
