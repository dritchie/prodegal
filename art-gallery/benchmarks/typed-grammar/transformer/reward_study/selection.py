"""Run in ~/prodegal. Build a report snapshot from completed simulation shards."""
import json,sys,subprocess,time
from pathlib import Path
import numpy as np
from PIL import Image
d=Path(sys.argv[1]) if __name__=='__main__' else None
def measure(r):
    x=np.asarray(Image.open(d/(r['id']+'.webp')).convert('RGB'),dtype='f')/255
    red,g,b=x.transpose(2,0,1)
    chroma=np.stack([red-g,.5*(red+g)-b])
    color=np.sqrt(chroma.var((1,2)).sum())+.3*np.linalg.norm(chroma.mean((1,2)))
    y=.2126*red+.7152*g+.0722*b
    edge=np.hypot(np.diff(y,axis=0)[:,:-1],np.diff(y,axis=1)[:-1])
    mid=edge[48:144,48:144].sum()/(edge.sum()+1e-6)
    return [color,y.mean(),y.std(),edge.mean(),mid,r['n'],r['dead']]
def prep(f):
    dest=f.with_suffix('.metrics')
    if not dest.exists():
        ops=subprocess.check_output(['tools/node-v22.16.0-linux-x64/bin/node',d/'selection_ops.mjs',f],text=True).splitlines()
        rows=json.loads(f.read_text())
        for r,o in zip(rows,ops,strict=True):
            del r['ids']
            r.update(ops=o.split(),m=list(map(float,measure(r))))
        dest.with_suffix('.part').write_text(json.dumps(rows))
        dest.with_suffix('.part').replace(dest)
    return json.loads(dest.read_text())
def report(files,*,scores_override=None,destination=None,include=None):
    rows=sum([prep(f) for f in files],[])
    x=np.concatenate([np.load(f.with_suffix('.npy')) for f in files]).astype(float)
    steps=sorted({r['step'] for r in rows})
    n=len(rows)
    assert len(x)==n==len(set(r['id'] for r in rows))
    src=np.array([steps.index(r['step']) for r in rows])
    scores=np.array([r['s'] for r in rows])
    if scores_override is not None:
        assert scores_override.shape==scores.shape and np.isfinite(scores_override).all()
        scores=scores_override
        for r,v in zip(rows,scores):r['s']=v.tolist()
    if include is not None:
        rows=[r for r,keep in zip(rows,include,strict=True) if keep]
        x,scores,src=x[include],scores[include],src[include]
        n=len(rows)
        output_steps=set(src)
        assert len(output_steps)==len(steps)
    ops=sorted(set(o for r in rows for o in r['ops']))
    has=np.array([[o in r['ops'] for o in ops] for r in rows],float)
    output=dict(n=n,steps=steps,groups=[],images={})
    def example(i):
        r=rows[i]
        output['images'][r['id']]=r
        return r['id']
    for group in range(-1,len(steps)):
        pool=np.arange(n) if group<0 else np.flatnonzero(src==group)
        if len(pool)<256:continue
        rng=np.random.default_rng(45282+group)
        draws=np.stack([rng.choice(pool,256,replace=False) for _ in range(2000)])
        # Midrank percentiles within this pool.
        pct=[]
        for s in scores.T:
            a=np.sort(s[pool])
            pct.append((np.searchsorted(a,s)+np.searchsorted(a,s,'right'))*.5/len(a))
        m=np.column_stack(([r['m'] for r in rows],[r['p'] for r in rows],np.eye(len(steps))[src],np.array(pct).T))
        results=[]
        for size in (1,4,16,64,256):
            picks=draws[np.arange(len(draws))[:,None],scores[draws[:,:size]].argmax(1)]
            values=[]
            for j,idx in enumerate(picks.T):
                w=np.bincount(idx,minlength=n)/len(idx)
                avg=w@m
                delta=w@has-has[pool].mean(0)
                changes=[[ops[i],float(delta[i])] for i in np.argsort(-abs(delta))[:6]]
                values.append(dict(avg=avg.tolist(),spread=float(1-np.linalg.norm(w@x)**2),
                    agree=(picks==idx[:,None]).mean(0).tolist(),ops=changes,
                    examples=[example(i) for i in idx[:12]]))
            results.append(values)
        output['groups'].append(dict(group=group,n=len(pool),results=results,
            top=[[example(i) for i in pool[np.argsort(-scores[pool,j])[:12]]] for j in range(4)]))
    ((destination or d)/'report.json').write_text(json.dumps(output,allow_nan=False))
    print(n,steps,len(output['images']),flush=True)
if __name__=='__main__':
    while True:
        files=sorted(d.glob('[0-3]-??.json'))
        count=sum(len(prep(f)) for f in files)
        if count==20000 or '--preview' in sys.argv:
            report(files)
            break
        time.sleep(15)
