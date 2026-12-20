"""Unblind only after a completed mixed export. Keep the two-policy estimand separate."""
from collections import Counter
from pathlib import Path
import hashlib,json,sys
import numpy as np
from tiers import parse_tiers,fit_tiers

def summarize(rows):
    rng=np.random.default_rng(9915)
    blind=[r for r in rows if r['kind']=='blind']
    assert len(blind)==20 and all(sum(r['current'])==2 for r in blind)
    assert all(all(r['current']) for r in rows if r['kind']!='blind')
    counts=[];top=[];kept=[0,0]
    for r in blind:
        if not r['tiers']:continue
        t=np.array(r['tiers']);c=np.array(r['current'])
        diff=t[~c,None]-t[c]
        counts.append([int((diff>0).sum()),int((diff==0).sum()),int((diff<0).sum())])
        top.append(int(np.sign(t[~c].min()-t[c].min())))
        for item in r['keepers']:
            if item['keep']:kept[int(c[r['images'].index(item['image'])])]+=1
    if not counts:return dict(sets=0)
    a=np.array(counts);q=(a[:,0]+a[:,1]*.5)/4
    boot=rng.choice(q,(20000,len(q))).mean(1)
    return dict(sets=len(a),pairs=a.sum(0).tolist(),share=float(q.mean()),
                ci=np.quantile(boot,[.025,.975]).tolist(),top=[top.count(k) for k in (1,0,-1)],kept=kept[::-1])

def metrics(m,y,w):
    if not len(m):return None
    return dict(hits=int((m[y==1]>0).sum()),strict=int((y==1).sum()),ties=int((y==.5).sum()),
                loss=float(np.average(np.logaddexp(0,m)-y*m,weights=w)))

def process(target,export,save=True):
    study=('adaptive' if target==750 else 'blind')+str(target)
    d=Path('online')/study
    out=Path('../../../../dist/graph-training/rloo')/('online-'+study)
    read=lambda f:json.loads(f.read_text())
    manifest=read(out/'groups.json');plan=read(d/'plan.json')
    assert len(manifest)==40 and Counter(r['kind'] for r in plan)==dict(blind=20,uncertain=10,random=5,high=5)
    g,y,w,k=parse_tiers(export,manifest,f'prodegal-online-round-{study}-tiers-v1')
    h=np.load(f'online/fresh{target}/prior.npz' if target in (1000,1250) else f'online/blind{target}/refit.npz')
    new=np.load(d/'full_features.npz')
    frozen=np.load(d/'predictions.npz')
    selection=np.load(d/'selection.npz')
    assert np.array_equal(h['weight'],selection['weight'])
    assert np.allclose(new['x']@h['weight'],frozen['review'])
    keys=[Path(k).name for m in manifest for k in m['images']]
    assert keys==list(new['keys'])==list(selection['keys']) and len(set(keys))==160
    assert list(new['hashes'])==[hashlib.sha256((out/'detail'/(k+'.webp')).read_bytes()).hexdigest() for k in keys]
    rows=[]
    for i,(r,p) in enumerate(zip(export['votes'],plan,strict=True)):
        rows.append(dict(number=i+1,images=r['images'],tiers=r['tiers'],keepers=r['keepers'],reason=r['reason'],
                         kind=p['kind'],style=p['style'],mapping=p['mapping'],current=p['current'],
                         review=frozen['review'][4*i:4*i+4].tolist(),rollout=frozen['rollout'][4*i:4*i+4].tolist()))
    result=dict(blind=summarize(rows),byKind={})
    a,b=g.transpose(2,0,1)
    for kind in ('blind','uncertain','high','random'):
        ix=np.array([r['kind']==kind for r in rows])[g[:,0,0]//4]
        result['byKind'][kind]={key:metrics((frozen[key][a]-frozen[key][b])[ix],y[ix],w[ix]) for key in ('review','rollout')}
    # Every ranked set contributes to the next head, but no additional
    # current-only set contributes to the checkpoint comparison above.
    n=len(h['x'])
    X=np.vstack([h['x'],new['x']]).astype(float)
    G=np.concatenate([h['groups'],g+n]);Y=np.vstack([h['targets'],y]);W=np.vstack([h['weights'],w])
    K=np.vstack([h['keep'],k+[n,0]])
    l2=.125
    result["l2"]=l2
    weight=fit_tiers(X,G,Y,W,l2=l2)
    a,b=G.transpose(2,0,1)
    delta=X[a]-X[b]
    result['train']=metrics(delta@weight,Y,W)
    if save:
        cv=[]
        if target==1250:
            fold=np.random.default_rng(750).permutation(len(X)//4)%10
            for old,start in [(750,200),(1000,250)]:
                folder=Path(f'online/keeper{old}')
                anchors=read(folder/'anchors.json')
                for j,group in enumerate(read(folder/'plan.json')):
                    anchor=anchors[group[0]['anchor']]
                    original=40*(anchor['step']//250) if old==750 else 210
                    fold[start+j]=fold[original+anchor['group']-1]
            fold=fold[G[:,0,0]//4]
            cv=np.empty_like(Y)
            for j in range(10):
                mask=fold!=j
                cv[~mask]=delta[~mask]@fit_tiers(X,G[mask],Y[mask],W[mask],l2=l2)
            result['validation']='Grouped ten-fold'
        for i in range(len(G) if target!=1250 else 0):
            mask=np.arange(len(G))!=i
            cv.append(delta[i]@fit_tiers(X,G[mask],Y[mask],W[mask],l2=l2))
        result['cv']=metrics(np.stack(cv),Y,W)
        np.savez(d/'refit.npz',weight=weight,groups=G,targets=Y,weights=W,keep=K,l2=l2,x=X)
        (out/'metrics.json').write_text(json.dumps(result,allow_nan=False))
        (out/'results.json').write_text(json.dumps(rows,allow_nan=False))
    return result
if __name__=='__main__':
    step=int(sys.argv[1])
    prefix='adaptive' if step==750 else 'blind'
    ballot=Path.home()/f'Downloads/artwork-round-{prefix}{step}-tiers-40.json'
    print(process(step,json.loads(ballot.read_text())))
