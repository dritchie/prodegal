"""Direct 1750 vs 3620 comparison. No selection by classifier or render time."""
import json,random,sys,subprocess as sp,hashlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from keeper_e10_draw import d,out
from keeper_e10_render import save
from keeper_versions import floor_scores
from review_pixels import render
base=d/'direct1750-3620'
dest=out/'blind-direct1750-3620-v2'
remote='cd ~/prodegal/runs/keeper-floor-3620/direct; '
def fetch(key):
    path=base/(key+'.npz')
    if not path.exists():
        cmd=remote+f'for i in $(seq 1 180); do test -s {key}.npz && break; sleep 5; done; test -s {key}.npz && tar cf - {key}.npz {key}.json'
        blob=sp.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd])
        sp.run(['tar','xf','-','-C',base],input=blob,check=True)
    batch=json.loads((base/(key+'.json')).read_text())
    policy,b=map(int,key.split('-'))
    assert batch['seed']==958100+900000+101*policy+b
    rows=[]
    with np.load(path) as z:
        for i,h,t in zip(z['valid'],z['hashes'],z['tips'],strict=True):
            rows.append(dict(name=f'{key}-{i}',digest=str(h),policy=policy,temp=1,index=int(batch['start']+i),ids=batch['ids'][i],tips=t))
    cache=base/(key+'-graphs.json')
    if not cache.exists():
        cmd='cd ~/prodegal; tools/node-v22.16.0-linux-x64/bin/node src/rloo.rWm79o/evaluate.mjs rollout'
        chunk=[{k:v for k,v in r.items() if k!='tips'} for r in rows]
        save(cache,json.loads(sp.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd],input=(json.dumps(chunk)+'\n').encode())))
    for x,r in zip(rows,json.loads(cache.read_text()),strict=True):
        assert x['index']==r['index']
        x['graph']=r['graph']
    return rows

def native(r):
    key=r['digest']
    try:
        render([(key,r['graph'])],dest)
        path=dest/(key+'.webp')
        with Image.open(path) as im:
            assert im.size==(900,900)
            im.load()
        return hashlib.sha256(path.read_bytes()).hexdigest()
    except (ValueError,OSError,sp.SubprocessError) as e:
        print('Excluded',key,str(e)[:80],flush=True)

def run():
    base.mkdir(exist_ok=True)
    dest.mkdir(exist_ok=True)
    if (dest/'manifest.json').exists():raise RuntimeError('Ballot already published')
    prior=set(json.loads((d/'votes.json').read_text())['hashes'])
    for f in d.glob('eval*/votes.json'):prior.update(json.loads(f.read_text())['hashes'])
    seen=set()
    rng=random.Random(17503620)
    plan=[]
    with ThreadPoolExecutor(7) as pool:
        for s in (1750,3620):
            queue=[]
            for b in range(30,37):
                rows=fetch(f'{s}-{b}')
                rng.shuffle(rows)
                for r in rows:
                    if r['digest'] in seen:continue
                    seen.add(r['digest'])
                    queue.append(r)
                    if len(queue)<=750:r['job']=pool.submit(native,r)
                print('loaded',s,b,len(queue),flush=True)
            n=0
            for r in queue:
                sha=r['job'].result() if 'job' in r else native(r)
                if not sha or sha in prior:continue
                prior.add(sha)
                r['sha']=sha
                plan.append(r)
                n+=1
                if n%50==0:print('ready',s,n,flush=True)
                if n==750:break
            assert n==750
    rng.shuffle(plan)
    public=[dict(id=i,file=r['digest'],sha=r['sha']) for i,r in enumerate(plan)]
    models=floor_scores(np.array([r['tips'] for r in plan],float),3621)
    np.savez(base/'scores.npz',names=list(models),logits=np.stack(list(models.values())),hashes=[r['sha'] for r in plan])
    save(base/'plan.json',[{k:r[k] for k in ('name','digest','sha','policy')} for r in plan])
    save(dest/'manifest.json',public)
if __name__=='__main__':run()
