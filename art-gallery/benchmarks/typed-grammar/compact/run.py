"""Convert the corpus on endymion. Reruns check completed shards before resuming."""
import concurrent.futures,hashlib,json,os,sys,subprocess,time,shutil
from pathlib import Path
here=Path(__file__).resolve().parent
src,out=map(Path,sys.argv[1:3])
workers=int(sys.argv[3]) if len(sys.argv)>3 else 10
assert workers>0 and src.resolve()!=out.resolve()
out.mkdir(exist_ok=True,parents=True)
def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()
def save(name,value):
    tmp=out/(name+'.tmp')
    tmp.write_text(json.dumps(value,indent=2))
    tmp.replace(out/name)
def convert(worker):
    subprocess.run(['node',here/'convert.mjs',src,out,str(worker),str(workers)],check=True)
config=dict(source=sha(src/'manifest.json'),codec=sha(here/'codec.mjs'),converter=sha(here/'convert.mjs'))
if (out/'config.json').exists():
    assert json.loads((out/'config.json').read_text())==config
else:
    assert not any(out.iterdir())
    save('config.json',config)
if not (out/'schema.json').exists():
    convert('schema')
shutil.copyfile(here/'codec.mjs',out/'codec.mjs')
schema=sha(out/'schema.json')
manifest=json.loads((src/'manifest.json').read_text())
start=time.monotonic()
with concurrent.futures.ThreadPoolExecutor(workers) as pool:
    tasks=[pool.submit(convert,i) for i in range(workers)]
    while True:
        for task in tasks:
            if task.done():
                task.result()
        if all(t.done() for t in tasks):
            break
        print(len(list(out.glob('*/*.verified'))),'shards',int(time.monotonic()-start),'seconds',flush=True)
        time.sleep(10)
    for task in tasks:
        task.result()
files=[]
for f in manifest['files']:
    data=json.loads((out/(f['file']+'.verified')).read_text())
    assert data['schema']==schema and data['source']==f['sha256'] and data['rows']==f['rows']
    assert data['sha256']==sha(out/f['file'])
    files.append(data)
totals={k:sum(f[k] for f in files) for k in ['rows','chars','bytes','shared','refs','instructions','named']}
assert totals['rows']==manifest['unique']
print(totals)
save('manifest.json',dict(format='straight-line-v2',schema=schema,counts=manifest['counts'],**totals,files=files))
