"""Tokenize a complete quant-adaptive-v1 snapshot on endymion."""
from pathlib import Path
import argparse,concurrent.futures as cf,hashlib,json,subprocess,time,shutil
p=argparse.ArgumentParser()
p.add_argument('source',type=Path)
p.add_argument('out',type=Path)
p.add_argument('--workers',type=int,default=10)
a=p.parse_args()
here=Path(__file__).resolve().parent
a.out.mkdir(exist_ok=True,parents=True)
def run(job):
    subprocess.run(['node',here/'build.mjs',a.source,a.out,str(job),str(a.workers)],check=True)
def sha(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
config={name:sha(here/name) for name in ['tokenizer.mjs','build.mjs']}
config['source']=sha(a.source/'manifest.json')
meta=a.out/'config.json'
if meta.exists():
    assert json.loads(meta.read_text())==config
else:
    assert not any(a.out.iterdir())
    meta.write_text(json.dumps(config,indent=2))
for name in ['codec.mjs','schema.json','rules.json','quantized.mjs']:
    shutil.copyfile(a.source/name,a.out/name)
shutil.copyfile(here/'tokenizer.mjs',a.out/'tokenizer.mjs')
run('vocab')
start=time.monotonic()
with cf.ThreadPoolExecutor(a.workers) as pool:
    tasks=[pool.submit(run,i) for i in range(a.workers)]
    while not all(t.done() for t in tasks):
        print(len(list(a.out.glob('*/*.json'))),'verified shards',int(time.monotonic()-start),'seconds',flush=True)
        time.sleep(10)
    for t in tasks:t.result()
print('Conversion complete',flush=True)
