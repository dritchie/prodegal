from keeper_e10_draw import d,out,json,sp,sys
from keeper_e10_render import save
import numpy as np, hashlib
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import random
target=int(sys.argv[1]) if len(sys.argv)>1 else 250
assert target>0
base=d/('eval2' if target==250 else f'eval{target}')
dest=out/f'blind{target}-v2'
floor='--floor' in sys.argv
if floor:
    assert target in (1250,1500,1750,3620)
    base=d/f'eval-floor{target}'
    dest=out/f'blind-floor{target}-v2'
def prepare():
    if (base/'predictions.json').exists():return
    dest.mkdir(exist_ok=True)
    rng=random.Random(714195+target-250)
    pools=[]
    for step in (0,target):
        pool=[]
        for b in range(3):
            key=f'{step}-{b}'
            batch=json.loads((base/f'{key}.json').read_text())
            z=np.load(base/f'{key}.npz')
            for i,h in zip(z['valid'],z['hashes'],strict=True):
                pool.append(dict(name=f'{key}-{i}',digest=str(h),policy=step,temp=1,index=int(batch['start']+i),ids=batch['ids'][i]))
        rng.shuffle(pool)
        pools.append(pool)
    data=[x for pool in pools for x in pool]
    for j in range(0,len(data),256):
        chunk=data[j:j+256]
        cache=base/f'graphs-{j}.json'
        if not cache.exists():
            cmd='cd ~/prodegal; tools/node-v22.16.0-linux-x64/bin/node src/rloo.rWm79o/evaluate.mjs rollout'
            g=json.loads(sp.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd],input=(json.dumps(chunk)+'\n').encode()))
            save(cache,g)
        for x,r in zip(chunk,json.loads(cache.read_text()),strict=True):
            assert x['index']==r['index']
            x['graph']=r['graph']
    # Reuse identical native renders from the earlier pretrained control pool.
    import shutil
    prior={r['index']:r['graph'] for f in (d/'eval').glob('graphs-*.json') for r in json.loads(f.read_text()) if 'graph' in r}
    for x in (pools[0] if target==250 else []):
        old=out/'blind250'/(x['digest']+'.webp')
        if old.exists() and prior.get(x['index'])==x['graph']:
            with Image.open(old) as im:
                if im.size!=(900,900):continue
                im.load()
            shutil.copyfile(old,dest/old.name)
    print('Cached',len(list(dest.glob('*.webp'))),flush=True)
    def render(x):
        from review_pixels import render
        key=x['digest']
        try:
            render([(key,x['graph'])],dest)
            f=dest/(key+'.webp')
            assert Image.open(f).size==(900,900)
            x['sha']=hashlib.sha256(f.read_bytes()).hexdigest()
        except (ValueError,sp.SubprocessError,OSError) as e:print('failed',key,str(e)[:100])
    with ThreadPoolExecutor(7) as pool:
        for i,_ in enumerate(pool.map(render,{x['digest']:x for x in reversed(data)}.values())):
            if i%50==0: print(i,flush=True)
    n=min(sum('sha' in x for x in pool) for pool in pools)
    assert n>=350
    plan=[x for pool in pools for x in [r for r in pool if 'sha' in r][:n]]
    rng.shuffle(plan)
    save(base/'plan.json',[{k:x[k] for k in ('name','digest','policy','sha')} for x in plan])
    save(dest/'manifest.json',[dict(id=i,file=x['digest'],sha=x['sha']) for i,x in enumerate(plan)])
if __name__=='__main__':prepare()

def freeze(voted):
    from pathlib import Path
    head=np.load(d/'rl2/head.npz')
    ref=np.load(d/'keeper.npz')
    for k in ('weight','bias'):np.testing.assert_array_equal(head[k],ref[k])
    if floor:head=np.load(d/'versions/through-1000/linear.npz')
    if floor and target>=2000:
        from floor_live_moe import probabilities
        head=dict(np.load(d/'versions/floor-1750/model.npz'))
    plan=json.loads((base/'plan.json').read_text())
    public=json.loads((dest/'manifest.json').read_text())
    # Identical draws stay in the unfiltered analysis. Show one copy in review.
    if not voted and not (base/'predictions.json').exists():
        seen=set()
        unique=[]
        for r in plan:
            if r['sha'] not in seen:
                unique.append(r)
                seen.add(r['sha'])
        quota=min(sum(r['policy']==step for r in unique) for step in (0,target))
        assert quota>=350
        remaining={0:quota,target:quota}
        plan=[]
        for r in unique:
            if remaining[r['policy']]:
                plan.append(r)
                remaining[r['policy']]-=1
        public=[dict(id=i,file=r['digest'],sha=r['sha']) for i,r in enumerate(plan)]
        save(base/'plan.json',plan)
        save(dest/'manifest.json',public)
    assert len(set(r['sha'] for r in plan))==len(plan)
    assert sum(r['policy']==target for r in plan)*2==len(plan)
    scores={}
    for policy in [0,target]:
        for batch in range(3):
            with np.load(base/f'{policy}-{batch}.npz') as z:
                prob=probabilities(z['tips'],head) if floor and target>=2000 else 1/(1+np.exp(-(z['tips']@head['weight']+head['bias'])))
                for i,h,v in zip(z['valid'],z['hashes'],prob,strict=True):
                    scores[f'{policy}-{batch}-{i}']=(str(h),float(v))
    preds=[]
    for i,(r,p) in enumerate(zip(plan,public,strict=True)):
        key,score=scores[r['name']]
        assert p==dict(id=i,file=key,sha=r['sha']) and key==r['digest']
        file=dest/(key+'.webp')
        assert hashlib.sha256(file.read_bytes()).hexdigest()==r['sha']
        with Image.open(file) as im:assert im.size==(900,900)
        preds.append(dict(**r,score=score))
    frozen=base/'predictions.json'
    if not voted and not frozen.exists():save(frozen,preds)
    assert json.loads(frozen.read_text())==preds
    if voted:
        study=f'keeper-blind-floor{target}' if floor else f'keeper-blind{target}'
        v=json.loads((Path.home()/f'Downloads/{study}-{len(plan)}.json').read_text())
        assert v['study']==f'{study}-v2'
        assert v['viewed']==list(range(len(public))) and v['hashes']==[r['sha'] for r in plan]
        kept=set(v['keepers'])
        assert len(kept)==len(v['keepers']) and kept<=set(v['viewed'])
        save(base/'votes-map.json',{r['name']:[i+1,'Kept' if i in kept else 'Pass'] for i,r in enumerate(plan)})
        save(base/'votes.json',v)
        import re, trends
        flags={}
        for step in (0,target):
            for x in trends.pool(step):
                flags[x['name']]=dict(disk=bool(re.search(r'map_hyperbolic\(\d+,disk,',x['code'])),
                    seven=bool(re.search(r'map_hyperbolic\(\d+,disk,7\)',x['code'])),hyper='map_hyperbolic' in x['ops'])
        save(dest/'results.json',[dict(number=i+1,file=r['digest'],policy=r['policy'],**flags[r['name']],
             score=r['score'],keep=i in kept) for i,r in enumerate(preds)])
        for k in [0,target]:
            use=[i for i,r in enumerate(plan) if r['policy']==k]
            print(k,'kept',len(kept.intersection(use)),'out of',len(use),'expected',sum(preds[i]['score'] for i in use))
    if floor:
        from keeper_versions import floor_scores as all_scores
        features={}
        for policy in (0,target):
            for b in range(3):
                z=np.load(base/f'{policy}-{b}.npz')
                features.update({f'{policy}-{b}-{i}':x for i,x in zip(z['valid'],z['tips'])})
        file=base/'floor-scores.npz'
        if not voted and not file.exists():
            models=all_scores(np.array([features[r['name']] for r in plan],float),target)
            np.savez(file,names=list(models),logits=np.stack(list(models.values())),hashes=[r['sha'] for r in plan])
        z=np.load(file)
        assert list(z['hashes'])==[r['sha'] for r in plan]
        if voted:
            from keeper_losses import evaluate
            for name,vv in zip(z['names'],z['logits']):
                print(name,evaluate(np.isin(np.arange(len(plan)),list(kept)).astype(float),vv))
            sp.run([sys.executable,'online/trends.py',str(target),'--keeper','--floor'],check=True)
        return
    from keeper_versions import benchmark as compare_versions,build,publish
    compare_versions(target,voted)
    from keeper_moe import benchmark
    benchmark(target,voted)
    sp.run([sys.executable,'online/trends.py',str(target),'--keeper'],check=True)
    if voted and target>500:
        build(target)
        publish()
