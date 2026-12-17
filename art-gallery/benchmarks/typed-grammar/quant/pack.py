import json,hashlib,time,shutil,sys,subprocess
from pathlib import Path
import concurrent.futures as cf
src=Path('data/compact-v2')
out=Path('data/quant-adaptive-v1')
here=Path(__file__).resolve().parent
out.mkdir(exist_ok=True)
workers=int(sys.argv[1])
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def save(name,obj):
    tmp=out/(name+'.tmp')
    tmp.write_text(json.dumps(obj,indent=2))
    tmp.replace(out/name)
def run(index):
    subprocess.run(['node',here/'pack.mjs',src,out,str(index),str(workers)],check=True)
config={p:sha(here/p) for p in ['quant.mjs','quantized.mjs','pack.mjs','codec.mjs']}
config['source']=sha(src/'manifest.json')
if (out/'config.json').exists():
    assert json.loads((out/'config.json').read_text())==config
else:
    assert not any(out.iterdir())
    save('config.json',config)
for file in ['codec.mjs','quantized.mjs']:
    shutil.copyfile(here/file,out/file)
run('init')
manifest=json.loads((src/'manifest.json').read_text())
start=time.monotonic()
with cf.ThreadPoolExecutor(workers) as pool:
    jobs=[pool.submit(run,i) for i in range(workers)]
    while not all(j.done() for j in jobs):
        print(len(list(out.glob('*/*.verified'))),'verified shards',int(time.monotonic()-start),'seconds',flush=True)
        time.sleep(20)
    for j in jobs:j.result()
files=[]
for f in manifest['files']:
    p=out/f['file']
    item=json.loads(Path(str(p)+'.verified').read_text())
    assert item['source']==f['sha256'] and item['rows']==f['rows'] and item['sha256']==sha(p)
    files.append(item)
totals={k:sum(f[k] for f in files) for k in ['rows','seeds','chars','bytes']}
assert totals['rows']==manifest['rows']
info=dict(format='quant-adaptive-v1',counts=manifest['counts'],schema=sha(out/'schema.json'),rules=sha(out/'rules.json'),**totals)
print(info,flush=True)
save('manifest.json',dict(**info,files=files))
save('summary.json',info)
