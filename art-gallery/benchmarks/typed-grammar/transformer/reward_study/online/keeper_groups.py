"""Freeze training-only groups. Run from reward_study after syncing keeper_draw outputs."""
import json,random,subprocess,sys
from pathlib import Path
import numpy as np
from review_pixels import render
from full_features import extract

step=1250 if '1250' in sys.argv else 1000 if '1000' in sys.argv else 750
d=Path(f'online/keeper{step}')
root=Path('../../../../dist/graph-training/rloo')
out=root/f'online-keeper{step}'
read=lambda p:json.loads(p.read_text())
def select():
    prior={Path(k).name for p in root.glob('online-*/groups.json') if p.parent!=out for g in read(p) for k in g['images']}
    anchors=read(d/'anchors.json')
    pool={}
    rows=[]
    for study in ['blind250','blind500','blind750','adaptive750']+(['blind1000'] if step>=1000 else [])+(['blind1250'] if step>=1250 else []):
        for p in sorted((d.parent/study).glob('[0-9]*-*.npz')):
            z=np.load(p)
            j=read(p.with_suffix('.json'))
            for h,i,s in zip(z['hashes'],z['valid'],z['sig']):
                pool[str(h)]=(dict(key=str(h),ids=j['ids'][int(i)],index=int(j['start']+int(i)),kind='retrieval'),s)
    rows.extend(pool.values())
    for p in sorted(d.glob('c*.npz')):
        z=np.load(p)
        for h,r,s in zip(z['keys'],read(p.with_suffix('.json')),z['sig']):
            rows.append((dict(r,key=str(h)),s))
    sig=np.stack([s for _,s in rows]).astype(float)
    sig/=np.linalg.norm(sig,axis=1,keepdims=True)
    targets=np.stack([pool[Path(a['key']).name][1] for a in anchors])
    scores=targets@sig.T
    rng=random.Random(step)
    groups=[]
    used=[]
    if (d/'exclude.json').exists():prior.update(read(d/'exclude.json'))
    from keeper_challenge import styles
    labels=styles(d.parent,sig)
    indices={r['key']:i for i,(r,_) in enumerate(rows) if r['kind']=='retrieval'}
    for a in sorted(range(len(scores)),key=lambda i:not anchors[i].get('challenge')):
        score=scores[a]
        anchor=anchors[a]
        group=[]
        if anchor.get('challenge'):
            key=Path(anchor['key']).name
            used.append(indices[key])
            group.append(dict(pool[key][0],anchor=a,kind='keeper'))
            for _ in range(2):
                options=[indices[k] for k in anchor['high'] if k not in prior]
                i=next((i for limit in [.94,.96,.98] for i in options if max(sig[used]@sig[i])<limit),None)
                if i is None:raise ValueError(f'Refill current policy for style {anchor["style"]} and refresh scores')
                assert labels[i]==anchor['style']
                used.append(i)
                r=rows[i][0]
                prior.add(r['key'])
                group.append(dict(r,anchor=a,kind='high'))
        extra='retrieval' if step==750 else ['mutation','completion'][a%2]
        for kind in (['mutation'] if group else ['mutation','completion',extra,'retrieval']):
            candidates=[i for i in np.argsort(-score) if (r:=rows[i][0])['kind']==kind and r.get('anchor',a)==a and r['key'] not in prior and (not anchor.get('challenge') or labels[i]==anchor['style'])]
            i=next(i for limit in [.96,.975,.99] for i in candidates if score[i]<limit and (not used or max(sig[used]@sig[i])<limit))
            r=rows[i][0]
            prior.add(r['key'])
            used.append(i)
            group.append(dict(r,anchor=a,similarity=float(score[i])))
        print(a,[round(r.get('similarity',0),3) for r in group],flush=True)
        rng.shuffle(group)
        groups.append(group)
    rng.shuffle(groups)
    (d/'plan.json').write_text(json.dumps(groups))
    return groups

def prepare(groups):
    rows=sum(groups,[])
    keys=[r['key'] for r in rows]
    payload=[dict(temp=1,index=r['index'],ids=r['ids']) for r in rows]
    result=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','cd ~/prodegal; tools/node-v22.16.0-linux-x64/bin/node src/rloo.rWm79o/evaluate.mjs rollout'],input=(json.dumps(payload)+'\n').encode())
    graphs=json.loads(result)
    assert len(graphs)==len(set(keys))==4*len(groups)
    for r,g in zip(rows,graphs):
        assert g['stage']=='ready' and r['index']==g['index'],r['key']
    (d/'graphs.json').write_bytes(result)
    out.mkdir(exist_ok=True)
    from keeper_challenge import check_native
    import shutil,hashlib
    anchors=read(d/'anchors.json')
    (out/'detail').mkdir(exist_ok=True)
    for r in rows:
        if r['kind']!='keeper':continue
        folder,key=anchors[r['anchor']]['key'].split('/')
        src=root/folder/'detail'/(key+'.webp')
        digest=next(h for group in read(root/folder/'groups.json') for name,h in zip(group['images'],group['detailHashes']) if Path(name).name==key)
        assert hashlib.sha256(src.read_bytes()).hexdigest()==digest
        shutil.copyfile(src,out/'detail'/src.name)
    render([(r['key'],g['graph']) for r,g in zip(rows,graphs) if r['kind']!='keeper'],out/'detail')
    extract(d,out/'detail',keys)
    z=np.load(d/'full_features.npz')
    assert list(z['keys'])==keys and len(set(z['hashes']))==4*len(groups)
    check_native(d,anchors,groups,z,np.load(f'online/blind{step}/refit.npz')['weight'])
    np.savez(d/'predictions.npz',review=z['x']@np.load(f'online/blind{step}/refit.npz')['weight'])
    manifest=[dict(family=f'keeper{step}-{i+1}',images=[out.name+'/'+r['key'] for r in g],prompt=False,askKeep=True,ranking='tiers',resolution=900,detail=True,detailHashes=z['hashes'][4*i:4*i+4].tolist()) for i,g in enumerate(groups)]
    (d/'groups.json').write_text(json.dumps(manifest))

if __name__=='__main__':
    if (out/'groups.json').exists():raise SystemExit('Ballot already published')
    groups=select()
    if '--render' in sys.argv:prepare(groups)
