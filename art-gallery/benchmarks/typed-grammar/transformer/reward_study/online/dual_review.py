"""First adaptive ballot for the combined run. No reserved benchmark families."""
from pathlib import Path
import json,sys,subprocess as sp
import numpy as np
import allkeep as ak
from rank_solver import solve
from dual_sync import d,remote,prefix,target
from keeper_challenge import styles
from corrective import base,root,read
import corrective
from full_features import extract
out=root/f'online-dual{target}'

def models():
    z=np.load(d/'training.npz')
    a,b=z['groups'].transpose(2,0,1)
    x=z['x']*np.sqrt(2)
    def fit(x):
        return solve((x[a]-x[b]).reshape(-1,768),z['y'].ravel(),z['w'].ravel(),np.full(768,.125))
    heads=np.stack([fit(v) for v in np.split(x,2,axis=1)])
    anchors=read(corrective.d/'anchors.json')
    excluded=set(read(base/'allkeep1250/reserved.json'))
    for r,v in zip(read(base/'allkeep1250/plan.json'),read(base/'allkeep1250/votes.json')['votes']):
        for item,answer in zip(r['items'],v['keepers'],strict=True):
            if 'anchor' in item and not answer['keep']:excluded.add(r['family'])
    for previous in range(250,target,250):
        prior=base/f'dual{previous}'
        offset=(target-previous)//250
        for group,vote in zip(read(prior/'plan.json'),read(prior/'votes.json')['votes'],strict=True):
            for item,answer in zip(group['items'],vote['keepers'],strict=True):
                if 'anchor' in item and answer['keep'] is False:
                    excluded.add(group['family'])
        # New keepers share a family with every other image on their ballot.
        prior_features=np.load(prior/'full_features.npz')
        for i,(group,vote) in enumerate(zip(read(prior/'plan.json'),read(prior/'votes.json')['votes'],strict=True)):
            for j,(item,answer) in enumerate(zip(group['items'],vote['keepers'],strict=True)):
                if 'anchor' in item or not answer['keep']:continue
                slot=4*i+j
                assert answer['image']==f'online-dual{previous}/'+prior_features['keys'][slot]
                anchors.append(dict(group=int(z['family'][-40*offset+i]),style=group['style'],
                    key=answer['image'],slot=len(z['x'])-160*offset+slot,digest=str(prior_features['hashes'][slot])))
    for r in anchors:
        if r['group'] in excluded:
            r['style']=-1
            continue
        # Remove the keeper and all follow-ups before mining its challengers.
        keep=z['family'][z['train']]!=r['group']
        design=z['x'][a[keep]]-z['x'][b[keep]]
        u=solve(design.reshape(-1,1536),z['y'][keep].ravel(),z['w'][keep].ravel(),np.full(1536,.125))
        r['weights']=u.reshape(2,768)*np.sqrt(2)
        r['score']=float(z['x'][r['slot']]@u)
    assert min(sum(a['style']==l for a in anchors) for l in range(5))>=3
    return heads,anchors

def more(start):
    stop=min(start+3,100)
    assert stop>start
    cmd=f'cd ~/prodegal && export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH" PYTHONPATH=tools/quant-packages:src/rloo.rWm79o:runs/probe122 HF_HUB_OFFLINE=1 && envs/title-lora/bin/python runs/dual{target}.v1/blind_draw.py {target} dual{target}.v1 %d %d >>runs/dual{target}.v1/blind.log 2>&1'%(start,stop)
    sp.run(remote+[cmd],check=True)
    files=' '.join(f'{target}-{i}.{{npz,json}}' for i in range(start,stop))
    with sp.Popen(remote+[prefix+'tar cf - '+files],stdout=sp.PIPE) as proc:
        sp.run(['tar','xf','-','-C',d],stdin=proc.stdout,check=True)
        assert proc.wait()==0

def prepare(refill=None):
    seen={Path(k).name for f in root.glob('online-*/groups.json') if f.parent!=out for g in read(f) for k in g['images']}
    previous=read(d/'batch.json') if refill else []
    seen.update(r['key'] for r in previous)
    pools=[[] for _ in range(5)]
    w=np.load(d/'head.npz')['weight']
    i=0
    while (len(pools[refill.style])<30 if refill else min(map(len,pools))<60):
        if not (d/f'{target}-{i}.npz').exists():more(i)
        z=np.load(d/f'{target}-{i}.npz')
        r=read(d/f'{target}-{i}.json')
        for j,k,l,x in zip(z['valid'],z['hashes'],styles(base,z['sig']),z['tips'],strict=True):
            if k in seen:continue
            seen.add(k)
            pools[l].append(dict(key=str(k),style=int(l),index=int(j+r['start']),ids=r['ids'][j],score=float(x@w)))
        i+=1
    batch=[]
    rng=np.random.default_rng(450000+target)
    if refill:
        pool=pools[refill.style]
        rng.shuffle(pool)
        if refill.kind=='high':pool.sort(key=lambda r:-r['score'])
        batch=previous+[dict(r,kind=refill.kind) for r in pool[:15]]
    for pool in ([] if refill else pools):
        rng.shuffle(pool)
        for kind,items in [('random',pool[:12]),('pool',pool[12:42]),('high',sorted(pool[42:],key=lambda v:-v['score'])[:18])]:
            batch.extend(dict(r,kind=kind) for r in items)
    (d/'batch.json').write_text(json.dumps(batch))

def main():
    if (out/'groups.json').exists():return
    heads=models()
    if not (d/'batch.json').exists():prepare()
    for attempt in range(6):
        old=corrective.d
        try:
            corrective.d=d
            if not (d/'native/full_features.npz').exists():corrective.render(read(d/'batch.json'),'native')
        finally:corrective.d=old
        if not (d/'native/sig.npz').exists():
            extract(d/'native',d/'renders',np.load(d/'native/full_features.npz')['keys'],'SigLIP2')
        try:
            ak.select(d,heads)
            break
        except ak.Refill as need:
            print('Refilling',need,flush=True)
            prepare(need)
            for f in ['full_features.npz','sig.npz']:
                (d/'native'/f).unlink(missing_ok=True)
    else:raise RuntimeError('More candidates required')
    ak.publish(d,out,heads[1])
if __name__=='__main__':main()

def freeze(voted=False):
    import hashlib
    from tiers import parse_tiers
    manifest=read(out/'groups.json')
    plan=read(d/'plan.json')
    f=np.load(d/'full_features.npz')
    scores=np.hstack([f['x'],f['sig']])@np.load(d/'head.npz')['weight']/np.sqrt(2)
    assert len(manifest)==40 and len(set(f['hashes']))==160
    for i,g in enumerate(manifest):
        for j,key in enumerate(g['images']):
            name=Path(key).name
            assert name==f['keys'][4*i+j]==plan[i]['items'][j]['key']
            assert hashlib.sha256((out/'detail'/(name+'.webp')).read_bytes()).hexdigest()==g['detailHashes'][j]==f['hashes'][4*i+j]
    saved=d/'predictions.npy'
    if not voted and not saved.exists():np.save(saved,scores)
    np.testing.assert_allclose(scores,np.load(saved))
    if voted:
        ballot=read(Path.home()/f'Downloads/artwork-round-dual{target}-tiers-40.json')
        g,y,w,k=parse_tiers(ballot,manifest,f'prodegal-online-round-dual{target}-tiers-v1')
        (d/'votes.json').write_text(json.dumps(ballot))
        u=scores[g[:,:,0]]-scores[g[:,:,1]]
        print('Frozen strict hits/total',int((u[y==1]>0).sum()),int((y==1).sum()),'keepers',k[:,1].sum(),len(k))
        labels=[dict(v,number=i+1,current=['anchor' not in r for r in plan[i]['items']]) for i,v in enumerate(ballot['votes'])]
        (out/'results.json').write_text(json.dumps(labels))
    sp.run([sys.executable,'online/trends.py',str(target),'--dual'],check=True)
