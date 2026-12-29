"""Run via portable/watch.py from reward_study. Keep the assignment key outside dist."""
import fcntl,gzip,hashlib,json,random,subprocess,sys,time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
from keeper_e10_render import render,save

root=Path('online/blind6000')
out=Path('../../../../dist/graph-training/rloo/keeper-e10/live/blind-direct6000-v2')
for d in (root,out):d.mkdir(parents=True,exist_ok=True)
lock=(root/'lock').open('a')
fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
manifest=out/'manifest.json'
if not manifest.exists():save(manifest,[])
remote='cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/blind6000 && '
def fetch(j,i):
    path=root/f'{j}-{i}.gz'
    if not path.exists():
        raw=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','--host','kalachakra',remote+'cat '+path.name],timeout=120)
        assert len(json.loads(gzip.decompress(raw)))==64
        path.write_bytes(raw)
    return json.load(gzip.open(path))

def one(pair):
    arm,index=pair
    row=blocks[index//64,arm][index%64]
    if 'g' not in row:return None
    name=hashlib.sha256(f'blind6000-{arm}-{index}'.encode()).hexdigest()[:24]
    info=render(name,dict(stage='ready',graph=row['g']),d=root,out=out,thumbnail=False)
    if info['status']!='ok':return None
    path=out/(name+'.webp')
    try:
        with Image.open(path) as im:
            assert im.size==(900,900)
            im.load()
        assert hashlib.sha256(path.read_bytes()).hexdigest()==info['sha']
    except Exception:
        (root/f'render-{name}.json').unlink(missing_ok=True)
        raise
    return dict(file=name,sha=info['sha'])

blocks={}
items=[]
key=[]
next_index=[0,0]
with ThreadPoolExecutor(max_workers=7) as pool:
    for block in range(13):
        for arm in range(2):blocks[block,arm]=fetch(block,arm)
        quota=min(64,750-len(items)//2)
        batch=[]
        need=[quota,quota]
        while any(need):
            pairs=[]
            for arm,n in enumerate(need):
                for index in range(next_index[arm],next_index[arm]+n):
                    if (index//64,arm) not in blocks:blocks[index//64,arm]=fetch(index//64,arm)
                    pairs.append((arm,index))
                next_index[arm]+=n
            for pair,result in zip(pairs,pool.map(one,pairs)):
                if result:
                    need[pair[0]]-=1
                    batch.append((pair,result))
                else:print('Replacing failed draw',pair,flush=True)
        random.Random(93256100+block).shuffle(batch)
        for pair,result in batch:
            key.append(pair)
            items.append(dict(id=len(items),status='ok',**result))
        old=json.loads(manifest.read_text())
        assert old[:len(items)]==items[:len(old)]
        if len(items)>len(old):
            save(root/'key.json',key)
            save(manifest,items)
        print(time.ctime(),len(items),'verified',flush=True)
assert len(items)==1500 and len({x['file'] for x in items})==1500
assert all(sum(a==i for a,j in key)==750 for i in range(2))
save(root/'complete.json',dict(total=len(items),attempts=next_index))
