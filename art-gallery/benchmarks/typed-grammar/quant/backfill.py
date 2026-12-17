"""Process the train tail in reverse while the forward workers own the first shards."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from subprocess import run
import sys
root=Path(__file__).resolve().parent
def start(kind):
    settings={
        'pack':('pack.mjs', ['data/compact-v2','data/quant-adaptive-v1'],6),
        'render':('render.mjs', [],3)
    }
    name,args,total=settings[kind]
    text=(root/name).read_text()
    if kind=='pack':
        text=text.replace('manifest.files.entries()', "manifest.files.filter(f=>f.file.startsWith('train/')).reverse().entries()")
        text=text.replace("const done=f.file", """const ordinal=Number(f.file.split('/')[1].slice(0,4));
  if(ordinal<=24||existsSync(join(out,'train/'+String(ordinal-24).padStart(4,'0')+'.jsonl.gz.verified')))break;
  const done=f.file""")
    else:
        text=text.replace('let shard=0;shard<10;shard++','let shard=9;shard>=0;shard--').replace('let j=0;j<100;j++','let j=99;j>=0;j--')
        text=text.replace('if(i%workers!==+worker||existsSync(path',"""if(i<36||existsSync(root+'/'+(i-36)+'.json')||Math.floor(i/12)%workers!==+worker||existsSync(path""")
    target=root/('reverse-'+name)
    target.write_text(text)
    def worker(i):
        run(['node',target,*args,str(i),str(total)],check=True)
    with ThreadPoolExecutor(total) as pool:
        list(pool.map(worker,range(total)))
start(sys.argv[1])
