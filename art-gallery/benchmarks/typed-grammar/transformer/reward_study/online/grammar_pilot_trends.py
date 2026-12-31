"""Non-ballot diagnostics for the frozen reward used during the three-arm pilot."""
import sys
import numpy as np,hashlib,json,gzip,shutil
from pathlib import Path
from collections import Counter
from operation_groups import grouped_rates
from PIL import Image
root=Path(__file__).resolve().parent/'grammar_pilot50'
out=root.parents[5]/'dist/graph-training/rloo/keeper-e10/pilot-data'
arms=['initial','baseline','reuse','double']
if '--mixture-pilot' in sys.argv and sys.argv[1]=='250':
    root=root.parent/'grammar_pilot250'
    out=out.parent/'pilot250-data'
    arms=arms[:3]
if "--continuous" in sys.argv:
    run="nearest9" if "--nearest" in sys.argv else "coverage9" if "--coverage" in sys.argv else "sl9" if "--supervised" in sys.argv else "mmd9" if "--mmd" in sys.argv else "prune9" if "--prune" in sys.argv else "sat9" if "--sat" in sys.argv else "triple9" if "--triple" in sys.argv else "continuous9"
    root=root.parent/("grammar_"+run)/sys.argv[1]
    out=out.parent/run/sys.argv[1]
    arms=["reuse"]
def write(path,data):
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,allow_nan=False,separators=(',',':')))
    tmp.replace(path)
def freeze():
    history=json.loads((out/'progress.json').read_text())['files']
    assert 'done.json' in history
    config=history['config.json']
    manifest={}
    for arm in arms:
        records=[]
        for j in range(4):
            folder=root/arm/f'eval{j}'
            rows=json.loads(gzip.decompress((folder/'rows.gz').read_bytes()))
            assert len(rows)==128
            a=np.load(folder/'features.npz')
            assert len(a['ix'])==history[f'{arm}/eval.json'][j]['valid']
            assert np.isclose(history[f'{arm}/eval.json'][j]['quality'],a['q'].mean())
            for k,i in enumerate(a['ix']):
                r=rows[i]
                assert r['q']==a['q'][k] and r['nodes']==a['nodes'][k]
                records.append(dict(file=f'{arm}/eval{j}/{i}.webp',q=r['q'],sha=hashlib.sha256((folder/f'{i}.webp').read_bytes()).hexdigest()))
        manifest[arm]=records
    write(root/'frozen.json',dict(head=config['head'],dino=config.get('dino'),scores=manifest))

def image_features(im):
    assert im.size==(384,384)
    a=np.asarray(im.convert('RGB'),dtype=np.float32)/255
    light=a@np.array([.2126,.7152,.0722],np.float32)
    rg=a[:,:,0]-a[:,:,1];yb=(a[:,:,0]+a[:,:,1])*.5-a[:,:,2]
    color=np.hypot(rg.std(),yb.std())+.3*np.hypot(rg.mean(),yb.mean())
    return dict(bright=float(light.mean()),contrast=float(light.std()),color=float(color),
        edge=float((np.abs(np.diff(light,axis=0)).mean()+np.abs(np.diff(light,axis=1)).mean())/2),
        dark=float((light<.05).mean()>.95),solid=float((a==a[0,0]).all()))
def summary(rows):
    result={k:float(np.mean([r[k] for r in rows])) for k in ('q','nodes','bright','contrast','color','edge','dark','solid')}
    if 'near' in rows[0]:result['near']=float(np.mean([r['near'] for r in rows]))
    result['groups']=grouped_rates(rows)
    result['ops']={k:v/len(rows) for k,v in Counter(op for r in rows for op in set(r['ops'])).items()}
    result["hybrid"]=sum(any(op.startswith("hybrid/") for op in r["ops"]) for r in rows)/len(rows)
    return result
def report():
    history=json.loads((out/'progress.json').read_text())['files']
    frozen=json.loads((root/'frozen.json').read_text())
    assert frozen['head']==history['config.json']['head']
    result={}
    for arm in arms:
        lookup={r['file']:r for r in frozen['scores'][arm]}
        records=[];vectors=[];errors=Counter()
        for j in range(4):
            folder=root/arm/f'eval{j}'
            rows=json.loads(gzip.decompress((folder/'rows.gz').read_bytes()))
            data=np.load(folder/'features.npz')
            if '--mmd' not in sys.argv:vectors.extend(data['x'])
            errors.update(str(r.get('error','unknown')) for r in rows if 'q' not in r)
            for i in data['ix']:
                src=folder/f'{i}.webp';r=rows[i]
                key=str(src.relative_to(root))
                assert lookup[key]['sha']==hashlib.sha256(src.read_bytes()).hexdigest() and r['q']==lookup[key]['q']
                with Image.open(src) as im:stats=image_features(im)
                records.append(dict(file=key,q=r['q'],nodes=r['nodes'],ops=r['ops'],**stats))
        if vectors:
            x=np.array(vectors,dtype=float)
            x/=np.linalg.norm(x,axis=1,keepdims=True)
            sim=x@x.T;np.fill_diagonal(sim,-np.inf)
            for i,r in enumerate(records):r['near']=float(sim[i].max())
        records.sort(key=lambda r:r['q'])
        selected=records[:24]+records[-24:]+records[24:-24:20]
        for r in selected:
            dest=out/r['file']
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(root/r['file'],dest)
        result[arm]=dict(all=summary(records),top=summary(records[-50:]),bottom=summary(records[:50]),
                high=records[-24:][::-1],low=records[:24],middle=records[24:-24:20],
                duplicates=len(records)-len(set(r['sha'] for r in lookup.values())),errors=errors)
    write(out/'trends.json',result)
    if '--mmd' in sys.argv:
        from radial_study import checkpoint
        checkpoint(int(sys.argv[1]),run)
        if run in ('coverage9','nearest9'):
            step=int(sys.argv[1])
            # Keep pooled MMD as an evaluation diagnostic only.
            from coverage_compare import kernel,keep,w
            x=np.concatenate([np.load(root/'reuse'/f'eval{j}'/'features.npz')['x'] for j in range(4)])
            x=x.reshape(len(x),5,2,768)[:,:,0].reshape(len(x),-1)
            x=x/np.linalg.norm(x,axis=1,keepdims=True)
            k=kernel(x,x)
            weights=np.stack([w,np.ones(len(w))/len(w)],axis=1)
            values=(k.sum(dtype=float)-k.trace())/(len(x)*(len(x)-1))-2*(kernel(x,keep)@weights).mean(0)+(weights*(kernel(keep,keep)@weights)).sum(0)
            path=out.parent/'mmd-history.json'
            hist=json.loads(path.read_bytes()) if path.exists() else [json.loads((out.parents[1]/'mmd9/mmd-history.json').read_bytes())[0]]
            write(path,[z for z in hist if z['step']!=step]+[dict(step=step,n=len(x),weighted=values[0],equal=values[1])])
            return
        from mmd_history_sync import update
        update(out.parent,[0,int(sys.argv[1])] if run=='sl9' else range(0,int(sys.argv[1])+1,250))

def backfill_groups():
    """Recompute graph-level unions without changing archived renders or scores."""
    local=Path(__file__).resolve().parent
    base=out.parent
    paths=[(local/'grammar_pilot250',base/'pilot250-data/trends.json','initial')]
    paths.extend((local/'grammar_continuous9'/p.parent.name,p,'reuse')
                 for p in (base/'continuous9').glob('*/trends.json'))
    for src,path,arm in paths:
        data=json.loads(path.read_bytes())
        rows=[r for j in range(4) for r in json.load(gzip.open(src/arm/f'eval{j}/rows.gz')) if 'q' in r]
        rows.sort(key=lambda r:r['q'])
        for key,sample in [('all',rows),('top',rows[-50:]),('bottom',rows[:50])]:
            assert data[arm][key]['ops']=={k:v/len(sample) for k,v in Counter(op for r in sample for op in set(r['ops'])).items()}
            data[arm][key]['groups']=grouped_rates(sample)
        write(path,data)
    print('Updated',len(paths),'evaluations')

if __name__=='__main__' and '--backfill-groups' in sys.argv:
    backfill_groups()
