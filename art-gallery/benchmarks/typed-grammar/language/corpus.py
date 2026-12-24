"""Parallel, resumable graph-only corpus builder. Run from the frozen source snapshot."""
import argparse, concurrent.futures as cf, collections, fcntl, hashlib, heapq
import json, os, pathlib, subprocess, threading, time

here=pathlib.Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('directory',type=pathlib.Path)
parser.add_argument('--workers',type=int,default=max(1,(len(os.sched_getaffinity(0)) if hasattr(os,"sched_getaffinity") else os.cpu_count() or 1)-1))
parser.add_argument('--shards',type=int,default=1000)
parser.add_argument('--size',type=int,default=1000)
args=parser.parse_args()
assert args.workers>0 and args.shards>0 and args.shards%20==0 and 0<args.size and args.shards*args.size<=10000000
out=args.directory.resolve()
out.mkdir(parents=True,exist_ok=True)
lock=(out/'lock').open('a')
fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def save(name,data):
    tmp=out/(name+'.tmp')
    tmp.write_text(json.dumps(data,sort_keys=True))
    tmp.replace(out/name)
cmd=['node',str(here/'corpus.mjs'),str(out)]
start=time.time()
ordinary=args.shards*19//20
config=dict(size=args.size,shards=args.shards,ordinary=ordinary,rendered=False,
            source={k:sha(here/k) for k in ['corpus.mjs','corpus.py','distribution.mjs','spec.mjs','codec.mjs','compile.mjs']})
if (out/'config.json').exists():assert json.loads((out/'config.json').read_text())==config
else:save('config.json',config)
subprocess.run(cmd+['spec'],check=True)
spec=sha(out/'spec.json')
forms=json.loads((out/'spec.json').read_text())['forms']
counts=collections.Counter({k:0 for k in forms})
sizes=collections.Counter()
errors=collections.Counter()
rates=collections.Counter()
parts={}
workers=[]
local=threading.local()
def run(i):
    stem=out/f'part-{i:04d}'
    meta=stem.with_suffix('.json')
    if meta.exists():
        result=json.loads(meta.read_text())
        assert result['sha256']==sha(stem.with_suffix('.jsonl.gz'))
    else:
        if not hasattr(local,'proc'):
            local.proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
            workers.append(local.proc)
        proc=local.proc
        task=dict(part=i,size=args.size,first=i*args.size)
        if i>=ordinary:
            a=(i-ordinary)*args.size
            task['targets']=targets[a:a+args.size]
        proc.stdin.write(json.dumps(task)+'\n')
        proc.stdin.flush()
        line=proc.stdout.readline()
        if not line:raise RuntimeError(f'Worker exited on shard {i}')
        result=json.loads(line)
    assert (result['part'],result['size'],result['first'],result['spec'])==(i,args.size,i*args.size,spec)
    assert result['size']==sum(result['sizes'].values())==result['attempts']-sum(result['errors'].values())
    return result
def status(phase):
    data=dict(phase=phase,graphs=len(parts)*args.size,goal=args.size*args.shards,workers=args.workers,
              elapsed=round(time.time()-start,2),bytes=sum(r['bytes'] for r in parts.values()),
              forms=sum(bool(c) for c in counts.values()),rejected=sum(errors.values()),updated=time.time())
    save('status.json',data)
    return data
try:
    with cf.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for phase,indices in [('ordinary',range(ordinary)),('targeted',range(ordinary,args.shards))]:
            if phase=='targeted':
                heap=[(n,k) for k,n in counts.items()]
                heapq.heapify(heap)
                targets=[]
                for _ in range((args.shards-ordinary)*args.size):
                    n,k=heap[0]
                    targets.append(k)
                    heapq.heapreplace(heap,(n+1,k))
                save('targets.json',targets)
            status(phase)
            futures=[pool.submit(run,i) for i in indices]
            try:
                for future in cf.as_completed(futures):
                    result=future.result()
                    parts[result['part']]=result
                    for c,k in [(counts,'counts'),(errors,'errors'),(rates,'rates'),(sizes,'sizes')]:c.update(result[k])
                    s=status(phase)
                    if len(parts)%10==0 or len(parts)==1:print(s,flush=True)
            except BaseException:
                for future in futures:future.cancel()
                raise
    assert len(parts)==args.shards and set(counts)==set(forms) and min(counts.values())>0
    save('manifest.json',dict(config=config,spec=spec,counts=counts,sizes=sizes,errors=errors,rates=rates,
          shards=[{k:parts[i][k] for k in ('part','first','size','bytes','sha256')} for i in range(args.shards)]))
    print(status('complete'),flush=True)
except BaseException:
    status('failed')
    raise
finally:
    for p in workers:p.stdin.close()
    for p in workers:p.wait()
