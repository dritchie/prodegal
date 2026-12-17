"""Run on endymion with python3 dataset.py OUTPUT [--workers N]."""
import argparse, collections, concurrent.futures, hashlib, json, os, pathlib, shutil, subprocess, time

here = pathlib.Path(__file__).resolve().parent
p = argparse.ArgumentParser(description=__doc__)
p.add_argument('output', type=pathlib.Path)
p.add_argument('--workers', type=int, default=min(8,max(1,len(os.sched_getaffinity(0))//2)))
p.add_argument('--parts', type=int, default=500)
p.add_argument('--size', type=int, default=2000)
args = p.parse_args()
assert 0 < args.parts*args.size <= 10000000 and min(args.workers,args.parts,args.size)>0
out = args.output.resolve()
out.mkdir(exist_ok=True, parents=True)
start = time.monotonic()
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
config = dict(parts=args.parts, size=args.size, schema=1,
              code={path.name:sha(path) for path in [here/'grammar.mjs',here/'dataset.mjs',*sorted((here.parent.parent/'dist').glob('*.js'))]})
meta = out/'config.json'
if meta.exists():
    if json.loads(meta.read_text())!=config:
        raise ValueError('Different data or code version. Choose another output directory.')
else:
    if any(out.iterdir()):
        raise ValueError('Expected an empty output directory.')
    meta.write_text(json.dumps(config,indent=2))
def work(i):
    path = out/f'{i:04d}.json'
    if not path.exists():
        subprocess.run(['node',here/'dataset.mjs',out,str(i),str(args.size)],check=True)
    info = json.loads(path.read_text())
    assert info['part']==i and info['count']==args.size
    assert sum(f['rows'] for f in info['files'])==args.size
    for f in info['files']:
        assert sha(out/f['file'])==f['sha256']
    return info
if shutil.disk_usage(out).free < 20*1024**3:
    raise RuntimeError('Less than 20 GiB free')
with concurrent.futures.ThreadPoolExecutor(args.workers) as pool:
    completed=[]
    for info in pool.map(work,range(args.parts)):
        completed.append(info)
        print(len(completed)*args.size,'verified records',round(time.monotonic()-start,1),'seconds',flush=True)
seen=set()
for i in range(args.parts):
    for line in (out/f'{i:04d}.hashes').read_text().splitlines():
        seen.add(bytes.fromhex(line))
assert len(seen)==args.size*args.parts, 'Duplicate graphs or incomplete digest list'
files = [f for info in completed for f in info['files']]
counts,errors=collections.Counter(),collections.Counter()
for f in files:
    counts[f['file'].split('/')[0]]+=f['rows']
for info in completed:
    errors.update(info['errors'])
report=dict(unique=len(seen),counts=counts,rejections=errors,
            compressedBytes=sum(f['bytes'] for f in files),maxBytes=max(i['maxBytes'] for i in completed),
            **{k:sum(i[k] for i in completed) for k in ('programBytes','shared','hybrid')})
print(report)
temp=out/'manifest.tmp'
temp.write_text(json.dumps(dict(**report,files=files),indent=2))
temp.replace(out/'manifest.json')
