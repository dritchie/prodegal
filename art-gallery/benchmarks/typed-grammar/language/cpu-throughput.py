"""Time independent JS processes on the complete pilot, using a dynamic work queue."""
import gzip,json,subprocess,sys,threading,time
from concurrent.futures import ThreadPoolExecutor

rows=json.load(gzip.GzipFile(fileobj=sys.stdin.buffer))['rows'][:int(sys.argv[2])]
script="""
import {renderPixels} from './data/grammar-v2-million/src/dist/engine.js'
import {renderHybrid} from './data/grammar-v2-million/src/dist/hybrid-renderer.js'
import {createInterface} from 'node:readline'
function solid(p){
 if(p.length!==192*192*4)throw Error('Unexpected image shape')
 for(let i=4;i<p.length;i+=4)if(p[i]!==p[0]||p[i+1]!==p[1]||p[i+2]!==p[2])return false
 return true
}
for await(const line of createInterface({input:process.stdin})){
 const g=JSON.parse(line)
 console.log(JSON.stringify(solid((g.version===3?renderHybrid:renderPixels)(g,192))))
}
"""
workers=int(sys.argv[1])
local=threading.local()
pool=[]
barrier=threading.Barrier(workers)
def init():
    local.proc=subprocess.Popen(['node','--input-type=module','-e',script],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    pool.append(local.proc)
def run(row):
    p=local.proc
    p.stdin.write(json.dumps(row['g'])+'\n')
    p.stdin.flush()
    return json.loads(p.stdout.readline())
def warmup(i):
    run(rows[0])
    barrier.wait(timeout=90)
try:
    with ThreadPoolExecutor(max_workers=workers,initializer=init) as executor:
        list(executor.map(warmup,range(workers)))
        start=time.perf_counter()
        flags=list(executor.map(run,rows))
        elapsed=time.perf_counter()-start
        print(json.dumps(dict(device='node',workers=workers,n=len(rows),seconds=elapsed,rate=len(rows)/elapsed,solid=[r['id'] for r,flag in zip(rows,flags) if flag])),flush=True)
finally:
    for p in pool:p.stdin.close()
    for p in pool:p.wait()
