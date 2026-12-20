"""Select matched challenges after the blind ballot. Keep provenance private until voting."""
from pathlib import Path
import json
import numpy as np
from tiers import fit_tiers

def read(path):
    return json.loads(path.read_text())

def styles(base,sig):
    proto=np.load(next((base/'round1/rloo.rWm79o/styles').glob('*.npz')))['text'].mean(1)
    return (sig@(proto/np.linalg.norm(proto,axis=1,keepdims=True)).T).argmax(-1)

def pool(root,base,step):
    seen={Path(k).name for p in root.glob('online-*/groups.json') for g in read(p) for k in g['images']}
    for p in root.glob('trends/*/data.json'):
        seen.update(r['digest'] for r in read(p)['rows'])
    rows=[]
    for p in sorted((base/f'blind{step}').glob(f'{step}-*.npz')):
        z=np.load(p)
        for k,s,x in zip(z['hashes'],z['sig'],z['tips'],strict=True):
            if k in seen:continue
            seen.add(k)
            rows.append((str(k),s,x))
    if not rows:raise ValueError('Refill current-policy draws before selecting challenges')
    keys,sig,x=map(np.stack,zip(*rows))
    return keys,sig,x,styles(base,sig)

def challenges(root,d,step,local):
    base=d.parent
    h=np.load(base/f'blind{step}/refit.npz')
    keys,sig,x,style=pool(root,base,step)
    # Hold out the entire related family when ranking original keepers.
    used={(r['step'],r['group']) for r in local}
    related={}
    for old,first in [(750,200),(1000,250)]:
        if old<step:
            old_dir=base/f'keeper{old}'
            original=read(old_dir/'anchors.json')
            for q,group in enumerate(read(old_dir/'plan.json')):
                a=original[group[0]['anchor']]
                related.setdefault((a['step'],a['group']),[]).append(first+q)
    ranked=[]
    for checkpoint,offset in [(250,160),(500,320),(750,480),(1000,840),(1250,1040)]:
        if checkpoint>step:break
        folder=base/f'blind{checkpoint}'
        full=np.load(folder/'full_features.npz')
        assert np.allclose(h['x'][offset:offset+160],full['x'])
        for i,g in enumerate(read(root/f'online-blind{checkpoint}/groups.json')):
            if (checkpoint,i+1) in used:continue
            start=offset+i*4
            keep=[int(j) for j,y in h['keep'] if y and start<=j<start+4]
            if not keep:continue
            excluded=[start//4]+related.get((checkpoint,i+1),[])
            mask=~np.isin(h['groups'][:,0,0]//4,excluded)
            assert start//4 in h['groups'][~mask,0,0]//4
            w=fit_tiers(h['x'],h['groups'][mask],h['targets'][mask],h['weights'][mask],l2=float(h['l2']))
            for j in keep:
                k=j-start
                key=g['images'][k]
                assert Path(key).name==full['keys'][i*4+k]
                name=read(folder/'plan.json')[i]['files'][k]
                stem,index=name.rsplit('-',1)
                z=np.load(folder/(stem+'.npz'))
                pos,=np.flatnonzero(z['valid']==int(index))
                category=int(styles(base,z['sig'][pos]))
                ix=np.flatnonzero(style==category)
                if len(ix)<10:continue
                scores=x[ix]@w
                score=float(z['tips'][pos]@w)
                pct=float((scores<score).mean())
                if pct>=.9:continue
                top=scores>=np.quantile(scores,.9)
                order=np.argsort(-scores)
                high=[str(keys[ix[q]]) for q in order if top[q]]
                ranked.append(dict(src=key.replace('/','/detail/')+'.webp',step=checkpoint,group=i+1,
                    percentile=pct,style=category,trainingGroup=start//4,excluded=excluded,high=high,
                    heldout=float(h['x'][j]@w),weight=w.tolist(),challenge=True))
    selected=[]
    reserved=set()
    for r in sorted(ranked,key=lambda a:a['percentile']):
        pair=r['step'],r['group']
        if pair in used:continue
        remaining=[k for k in r['high'] if k not in reserved]
        if len(remaining)<2:continue
        reserved.update(remaining[:2])
        used.add(pair)
        selected.append(r)
        if len(selected)==10:return selected
    raise ValueError(f'Only {len(selected)} eligible keeper sets. Check policy pool and coverage.')

def check_native(d,anchors,groups,z,current=None):
    failures=[]
    for i,g in enumerate(groups):
        a=anchors[g[0]['anchor']]
        if not a.get('challenge'):continue
        lo=4*i
        scores=z['x'][lo:lo+4]@np.array(a['weight'])
        j=next(j for j,r in enumerate(g) if r['kind']=='keeper')
        assert abs(scores[j]-a['heldout'])<.001
        live=z['x'][lo:lo+4]@current if current is not None else scores
        bad=[r['key'] for q,r in enumerate(g) if r['kind']=='high' and
             (scores[q]<=scores[j] or live[q]<=live[j])]
        failures.extend(bad)
    if failures:
        p=d/'exclude.json'
        p.write_text(json.dumps((read(p) if p.exists() else [])+failures))
        raise ValueError('Native score ordering reversed. Rerun selection with these alternatives excluded.')

def summarize(rows):
    pairs=[]
    for r in rows:
        if 'keeper' not in r['kinds'] or not r['tiers']:continue
        t=r['tiers'][r['kinds'].index('keeper')]
        pairs.extend(int(np.sign(u-t)) for u,k in zip(r['tiers'],r['kinds']) if k=='high')
    return dict(ranked=len(pairs)//2,wins=pairs.count(1),ties=pairs.count(0),losses=pairs.count(-1),
                share=(pairs.count(1)+.5*pairs.count(0))/len(pairs) if pairs else None)
