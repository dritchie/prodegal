"""Measure the exact uniformity decision on saved pilot graphs only."""
import gzip,json,sys,time,os,multiprocessing
import torch
from renderer import Renderer

torch.set_num_threads(1)
job=json.load(gzip.GzipFile(fileobj=sys.stdin.buffer))
assert job['size']==192
rows=job['rows']
assert len(rows)==500
def run(device,size,workers,graphs,repeat):
    if device=='cuda':torch.cuda.reset_peak_memory_stats()
    with Renderer(device,microbatch=size,cpu_workers=workers,resolution=192) as r:
        def batches(items):
            for i in range(0,len(items),size):
                yield r.prepare([g['g'] for g in items[i:i+size]])
        def measure(items):
            flags=[]
            start=time.perf_counter()
            for images in r.render_batches(batches(items)):
                flags.append((images==images[:,:,:1,:1]).flatten(1).all(1))
            solids=torch.cat(flags).tolist()
            elapsed=time.perf_counter()-start
            assert len(items)==len(solids)
            return elapsed,[row['id'] for row,flag in zip(items,solids) if flag]
        measure(graphs[:8])
        seconds,ids=measure(graphs)
        print(json.dumps(dict(device=device,size=size,workers=workers,n=len(graphs),repeat=repeat,
              seconds=seconds,rate=len(graphs)/seconds,solid=ids,peakMB=round(torch.cuda.max_memory_allocated()/1e6) if device=='cuda' else 0)),flush=True)
if sys.argv[1]=='gpu':
    for rep in range(int(sys.argv[2])):
        for size in ([1,8,16,32] if rep%2==0 else [32,16,8,1]):
            run('cuda',size,4,rows,rep)
else:
    # One synchronous renderer per CPU process. Fork before doing tensor work.
    assert os.environ['CUDA_VISIBLE_DEVICES']==''
    workers=min(len(os.sched_getaffinity(0)),16)
    ctx=multiprocessing.get_context('fork')
    barrier=ctx.Barrier(workers)
    def init():
        global renderer
        renderer=Renderer('cpu',cpu_workers=0,resolution=192)
    def check(i):
        image=renderer.render([rows[i]['g']])[0]
        return bool(torch.all(image==image[:,:,:1,:1]))
    def warmup(_):
        check(2)
        barrier.wait(timeout=120)
    n=int(sys.argv[2])
    with ctx.Pool(workers,initializer=init) as pool:
        pool.map(warmup,range(workers),chunksize=1)
        start=time.perf_counter()
        flags=pool.map(check,range(n),chunksize=1)
        elapsed=time.perf_counter()-start
        print(json.dumps(dict(device='cpu',workers=workers,n=n,seconds=elapsed,rate=n/elapsed,
              solid=[r['id'] for r,flag in zip(rows,flags) if flag])),flush=True)
