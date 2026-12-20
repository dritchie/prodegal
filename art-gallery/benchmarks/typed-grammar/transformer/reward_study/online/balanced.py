"""Two-sided matched follow-up. Run from reward_study after corrective1250."""
import json,sys,hashlib,shutil
from pathlib import Path
import numpy as np
from PIL import Image
import corrective as previous
from corrective import base,root,X,read,trained
from keeper_challenge import styles

old=base/'corrective1250'
d=base/'balanced1250'
d.mkdir(exist_ok=True)
out=root/'online-balanced1250'
anchors=read(old/'anchors.json')
orig=read(old/'plan.json')
reserved=read(old/'reserved.json')
def write(n,v):(d/n).write_text(json.dumps(v,allow_nan=False))

def pool():
    seen={Path(k).name for p in root.glob('online-*/groups.json') for g in read(p) for k in g['images']}
    for p in root.glob('trends/*/data.json'):seen.update(r['digest'] for r in read(p)['rows'])
    for p in root.glob('keepers*/data.json'):seen.update(Path(q['src']).stem for r in read(p)['rows'] for q in r['neighbors'])
    if (d/'exclude.json').exists():seen.update(read(d/'exclude.json'))
    rows=[];vec=[];tips=[]
    def add(k,s,x,r):
        if k in seen:return
        seen.add(k);rows.append(dict(r,key=str(k)));vec.append(s);tips.append(x)
    for name in ['corrective1250','blind1250','blind1000','adaptive750','blind750','blind500','blind250']:
        for f in sorted((base/name).glob('[0-9]*-*.npz')):
            z=np.load(f);b=read(f.with_suffix('.json'))
            for k,s,x,i in zip(z['hashes'],z['sig'],z['tips'],z['valid'],strict=True):
                add(k,s,x,dict(ids=b['ids'][i],index=int(b['start']+i),source=f.stem))
    for name in ['corrective1250','keeper1250','keeper1000','keeper750']:
        folder=base/name
        a=read(folder/'anchors.json')
        for f in sorted(folder.glob('c[0-9]*.npz')):
            z=np.load(f)
            for k,s,x,r in zip(z['keys'],z['sig'],z['tips'],read(f.with_suffix('.json')),strict=True):
                if r['kind']=='mutation':add(k,s,x,dict(ids=r['ids'],index=r['index'],source='edit',parent=a[r['anchor']]['key']))
    return rows,np.array(vec,dtype=float),np.array(tips,dtype=float)

def scores():
    table={}
    for f in sorted(d.glob('pass*/full_features.npz')):
        z=np.load(f)
        table.update({str(k):(x,str(v)) for k,x,v in zip(z['keys'],z['x'],z['hashes'],strict=True)})
    return table

def select():
    rows,sig,x=pool()
    sig/=np.linalg.norm(sig,axis=1,keepdims=True)
    labels=styles(base,sig)
    known=scores()
    native=np.array([r['key'] in known for r in rows])
    for j in np.flatnonzero(native):x[j]=known[rows[j]['key']][0]
    used=set()
    arr=[]
    for p in orig:
        i=p['anchor'];a=anchors[i]
        w=trained([*reserved,a['group']])
        sim=sig@a['sig']
        anchor=X[a['slot']]
        margins=x@w-anchor@w
        same=(labels==a['style'])&(sim<.971)
        edits=np.array([r.get('parent')==a['key'] for r in rows])
        other=np.array([r['source']!='edit' for r in rows])
        options={}
        for kind,sign in [('low',-1),('high',1),('mutation',0)]:
            if sign:
                feasible=same&other&(margins*sign>=np.where(native,.50,.85))
                if feasible.sum()<4:feasible=same&other&(margins*sign>=.50)
                quality=sim+.012*np.minimum(1.5,margins*sign)+.025*native
            else:
                feasible=edits&(labels==a['style'])&(sim<.993)
                quality=-abs(sim-.93)+.04*native
            options[kind]=np.flatnonzero(feasible)[np.argsort(-quality[feasible])]
        arr.append((min(map(len,options.values())),i,options,sim,margins))
    groups=[]
    for _,i,options,sim,margins in sorted(arr,key=lambda a:a[:2]):
        a=anchors[i]
        selected=[]
        for kind in ['mutation','low','high']:
            j=next((j for j in options[kind] if j not in used and (not selected or max(sig[selected]@sig[j])<.968)),None)
            if j is None:
                print('missing',i,kind,'style',a['style'],'available',len(options[kind]))
                break
            selected.append(j);used.add(j)
        if len(selected)!=3:continue
        items=[dict(key=Path(a['key']).name,kind='keeper')]+[dict(rows[j],kind=kind,sim=float(sim[j]),gap=float(margins[j])) for j,kind in zip(selected,['mutation','low','high'])]
        groups.append(dict(anchor=i,reserved=a['group'] in reserved,items=items))
    for kind in ['mutation','low','high']:
        print(kind,np.round(np.quantile([r['sim'] for p in groups for r in p['items'] if r['kind']==kind],[0,.25,.5,1]),3))
    todo=[r for g in groups for r in g['items'] if r['kind']!='keeper' and r['key'] not in known]
    print(len(groups),'sets',len(todo),'renders needed',flush=True)
    write('working.json',groups)
    return groups,todo
if __name__=='__main__':
    assert not (out/'groups.json').exists()
    groups,todo=select()
    if '--render' in sys.argv and todo:
        previous.d=d
        tag='pass'+str(len(list(d.glob('pass*/full_features.npz'))))
        write(tag+'.json',todo)
        previous.render(todo,tag)

def publish(groups):
    assert len(groups)==40 and not (out/'groups.json').exists()
    assert {g['anchor'] for g in groups}=={g['anchor'] for g in orig}
    rng=np.random.default_rng(482701)
    rng.shuffle(groups)
    native=scores()
    keys=[];hashes=[];images=[];manifest=[]
    dest=out/'detail'
    dest.mkdir(parents=True,exist_ok=True)
    for j,p in enumerate(groups):
        a=anchors[p['anchor']]
        w=trained([*reserved,a['group']])
        assert p['reserved']==(a['group'] in reserved)
        rng.shuffle(p['items'])
        for r in p['items']:
            k=r['key']
            if r['kind']=='keeper':
                path=root/(a['key'].replace('/','/detail/')+'.webp')
                x,digest=X[a['slot']],a['digest']
            else:
                path=d/'renders'/(k+'.webp')
                x,digest=native[k]
                gap=float((x-X[a['slot']])@w)
                if r['kind']=='high':assert gap>=.50
                if r['kind']=='low':assert gap<=-.50
                r['gap']=gap
            assert hashlib.sha256(path.read_bytes()).hexdigest()==digest
            assert Image.open(path).size==(900,900)
            shutil.copyfile(path,dest/path.name)
            keys.append(k);hashes.append(digest);images.append(x)
        manifest.append(dict(images=[out.name+'/'+k for k in keys[-4:]],family=f'balanced1250-{j+1}',askKeep=True,prompt=False,detail=True,resolution=900,detailHashes=hashes[-4:],ranking='tiers'))
    assert len(set(keys))==len(set(hashes))==160
    write('plan.json',groups)
    np.savez(d/'full_features.npz',keys=keys,hashes=hashes,x=images)
    write('groups.json',manifest)
    shutil.copyfile(d/'groups.json',out/'groups.json')

if __name__=='__main__' and '--publish' in sys.argv:
    assert not todo
    publish(groups)
