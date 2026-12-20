"""Step 1250 corrective survey. Run from reward_study. Keep split and keys private."""
from pathlib import Path
import numpy as np,json,sys,shutil,hashlib
from head_comparison1250 import family,roots,h,X,G,Y,W,linear,challenge,read
from keeper_challenge import styles
base=Path('online')
d=base/'corrective1250'
root=Path('../../../../dist/graph-training/rloo')
out=root/'online-corrective1250'
def write(name,v):
    (d/name).write_text(json.dumps(v,allow_nan=False))
def trained(exclude):
    return linear(X,~np.isin(roots,exclude),.125,np.zeros(X.shape[1]))
def collect():
    seen={Path(k).name for p in root.glob('online-*/groups.json') for g in read(p) for k in g['images']}
    for p in root.glob('trends/*/data.json'):
        seen.update(r['digest'] for r in read(p)['rows'])
    for p in root.glob('keepers*/data.json'):
        seen.update(Path(q['src']).stem for r in read(p)['rows'] for q in r['neighbors'])
    rows={}
    for folder in (base/'blind1250',d):
        for p in sorted(folder.glob('1250-*.npz')):
            z=np.load(p)
            t=read(p.with_suffix('.json'))
            for k,s,x,i in zip(z['hashes'],z['sig'],z['tips'],z['valid'],strict=True):
                if k not in seen:
                    rows[str(k)]=(s,x,dict(key=str(k),ids=t['ids'][i],index=int(t['start']+i),kind='high'))
    sig,x,meta=zip(*rows.values())
    return np.stack(sig),np.stack(x),list(meta),styles(base,np.stack(sig))
def stage():
    _,x,_,labels=collect()
    ranked=[]
    for study,offset in [('blind250',160),('blind500',320),('blind750',480),('adaptive750',640),('blind1000',840),('blind1250',1040)]:
        folder=base/study
        plan=read(folder/'plan.json')
        full=np.load(folder/'full_features.npz')
        assert np.array_equal(full['x'],X[offset:offset+160])
        for j,y in h['keep']:
            if not y or not offset<=j<offset+160:continue
            i=int(j-offset)
            group=int(j//4)
            stem,idx=plan[i//4]['files'][i%4].rsplit('-',1)
            idx=int(idx)
            z=np.load(folder/(stem+'.npz'))
            pos,=np.flatnonzero(z['valid']==idx)
            key=str(z['hashes'][pos])
            assert key==full['keys'][i]
            sig=z['sig'][pos]
            label=int(styles(base,sig))
            w=trained([group])
            scores=x[labels==label]@w
            pct=float((scores<z['tips'][pos]@w).mean())
            ranked.append(dict(key=f'online-{study}/'+key,group=group,slot=int(j),ids=read(folder/(stem+'.json'))['ids'][idx],
                style=label,sig=sig.tolist(),pct=pct,digest=str(full['hashes'][i]),challenge=True))
    unique={}
    for a in sorted(ranked,key=lambda a:a['pct']):
        unique.setdefault(a['group'],a)
    anchors=list(unique.values())
    print(len(anchors),np.bincount([a['style'] for a in anchors]),[round(a['pct'],2) for a in anchors[::5]])
    write('anchors.json',anchors)
    # Reuse the type-checked parameter mutation sampler with a new seed.
    src=(base/'keeper_draw.py').read_text().replace("step=int(d.name.removeprefix('keepers'))",'step=1250').replace('507502','921250').replace('56000000','65000000').replace('(48 if step>750 else 24)','16')
    (d/'mutations.py').write_text(src)
    shutil.copy(base/'keeper1250/keeper_sample.py',d)
if __name__=='__main__' and sys.argv[1]=='stage':
    assert not (d/'anchors.json').exists()
    stage()

import subprocess,io
from PIL import Image
from concurrent.futures import ThreadPoolExecutor,as_completed
from full_features import extract

def render(records,tag):
    temp=d/tag
    temp.mkdir(exist_ok=True)
    folder=d/'renders'
    folder.mkdir(exist_ok=True)
    todo=[r for r in records if not (folder/(r['key']+'.webp')).exists()]
    if todo:
        payload=[dict(index=r['index'],temp=1,ids=r['ids']) for r in todo]
        raw=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','cd ~/prodegal; tools/node-v22.16.0-linux-x64/bin/node src/rloo.rWm79o/evaluate.mjs rollout'],input=(json.dumps(payload)+'\n').encode())
        graphs=json.loads(raw)
        assert len(graphs)==len(todo)
        def one(pair):
            r,g=pair
            assert g['index']==r['index']
            if g['stage']!='ready':return False
            try:
                raw=subprocess.run(['node','online/review_pixels.mjs','900'],input=json.dumps(g['graph']).encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=420).stdout
                assert len(raw)==900*900*4
                im=Image.frombytes('RGBA',(900,900),raw).convert('RGB')
                im.save(folder/(r['key']+'.webp'),lossless=True,method=1)
                return True
            except (subprocess.SubprocessError,ValueError,AssertionError) as e:
                print('failed',r['key'],str(e)[:140],flush=True)
                return False
        with ThreadPoolExecutor(3 if tag=='edits' else 7) as executor:
            tasks=[executor.submit(one,p) for p in zip(todo,graphs)]
            for i,t in enumerate(as_completed(tasks),1):
                t.result()
                if i%10==0:print(tag,i,len(tasks),flush=True)
    keys=[r['key'] for r in records if (folder/(r['key']+'.webp')).exists()]
    extract(temp,folder,keys)

def reserve(anchors):
    rng=np.random.default_rng(91250)
    old=set(family[challenge])
    val=[]
    for label in range(5):
        pool=[a for a in anchors if a['group'] not in old and a['style']==label and a['pct']<.8]
        val.extend(int(i) for i in rng.choice([a['group'] for a in pool],2,replace=False))
    return val

def high():
    anchors=read(d/'anchors.json')
    val=reserve(anchors)
    write('reserved.json',val)
    sig,x,meta,labels=collect()
    # Use the same selection head for all five styles. No reserved labels.
    w=trained(val)
    picks=[]
    for l in range(5):
        ix=np.flatnonzero(labels==l)
        score=x[ix]@w
        need=sum(a['style']==l and a['pct']<=.82 for a in anchors)
        num=max(need*2+6,18)
        print(l,len(ix),need,num,flush=True)
        for j in np.argsort(-score)[:num]:
            k=ix[j]
            picks.append(dict(meta[k],sig=sig[k].tolist(),style=l,pct=float((score<score[j]).mean())))
    write('high.json',picks)
    render(picks,'high')

if __name__=='__main__' and sys.argv[1]=='high':high()

def edits():
    anchors=read(d/'anchors.json')
    prior={Path(k).name for p in root.glob('online-*/groups.json') for g in read(p) for k in g['images']}
    prior.update(r['key'] for r in read(d/'high.json'))
    if (d/'exclude.json').exists():prior.update(read(d/'exclude.json'))
    edits={}
    for folder in [d,base/'keeper750',base/'keeper1000',base/'keeper1250']:
        old=read(folder/'anchors.json')
        for p in sorted(folder.glob('c[0-9]*.npz')):
            z=np.load(p)
            for r,k,s in zip(read(p.with_suffix('.json')),z['keys'],z['sig'],strict=True):
                if r['kind']!='mutation' or k in prior:continue
                edits.setdefault(old[r['anchor']]['key'],[]).append((dict(r,key=str(k)),s))
    picks=[]
    for i,a in enumerate(anchors):
        if a['pct']>.94:continue
        if a['key'] not in edits:continue
        records,sig=zip(*edits[a['key']])
        score=np.stack(sig)@a['sig']
        label=styles(base,np.stack(sig))
        eligible=[j for j in np.argsort(abs(score-.936)) if label[j]==a['style'] and score[j]<.992 and records[j]['key'] not in prior]
        if not eligible:
            print('no matching edit',i,a['group'])
            continue
        j=eligible[0]
        picks.append(dict(records[j],anchor=i,similarity=float(score[j]),sig=sig[j].tolist()))
        prior.add(records[j]['key'])
    print('edits',len(picks))
    write('edits.json',picks)
    render(picks,'edits')

def features(tag):
    z=np.load(d/tag/'full_features.npz')
    return {str(k):(x,str(v)) for k,x,v in zip(z['keys'],z['x'],z['hashes'],strict=True)}

def select():
    anchors=read(d/'anchors.json')
    val=read(d/'reserved.json')
    ed={r['anchor']:r for r in read(d/'edits.json')}
    data={**features('high'),**features('edits')}
    high=[r for r in read(d/'high.json') if r['key'] in data]
    if (d/'exclude.json').exists():
        high=[r for r in high if r['key'] not in read(d/'exclude.json')]
    vectors=np.stack([data[r['key']][0] for r in high])
    sig=np.stack([r['sig'] for r in high])
    live=vectors@h['weight']
    rng=np.random.default_rng(70210)
    # Reserve scarce higher-scoring alternatives for the harder matches first.
    eligible=[]
    for i,a in enumerate(anchors):
        if i not in ed or ed[i]['key'] not in data:continue
        x=X[a['slot']]
        weight=trained([*val,a['group']])
        delta=(vectors-x)@weight
        curr=live-x@h['weight']
        same=np.array([r['style']==a['style'] for r in high])
        margin=np.minimum(delta,curr)
        mask=same&(margin>0)&(sig@a['sig']<.96)&(sig@ed[i]['sig']<.96)
        opts=np.flatnonzero(mask)
        if len(opts)<2:
            print('Not enough higher scores',i,a['style'],len(opts),a['group'] in val)
            continue
        eligible.append((i,opts,margin))
    selected=[];used=set()
    for i,opts,margin in sorted(eligible,key=lambda p:(anchors[p[0]]['group'] not in val,p[0])):
        selected.append((i,opts,margin))
        if len(selected)==40:break
    print('Eligible',len(eligible),'selected',len(selected))
    picked=[]
    for i,opts,margin in sorted(selected,key=lambda p:len(p[1])):
        a=anchors[i]
        avail=[j for j in opts if j not in used]
        pairs=[(j,k) for j in avail for k in avail if j<k and sig[j]@sig[k]<.96]
        if not pairs:
            print('collision',i,a['style'],len(opts),len(avail))
            continue
        j,k=max(pairs,key=lambda pair:sum(margin[q] for q in pair))
        used.update([j,k])
        g=[dict(key=Path(a['key']).name,kind='keeper'),ed[i],high[j],high[k]]
        rng.shuffle(g)
        picked.append(dict(anchor=i,reserved=a['group'] in val,items=g))
    assert len(picked)==40 and sum(r['reserved'] for r in picked)==10
    rng.shuffle(picked)
    write('plan.json',picked)
    groups=[];keys=[];features_out=[];digests=[]
    for j,p in enumerate(picked):
        a=anchors[p['anchor']]
        images=[];hashes=[]
        for r in p['items']:
            key=r['key']
            if r['kind']=='keeper':
                src=root/(a['key'].replace('/','/detail/')+'.webp')
                x,digest=X[a['slot']],a['digest']
            else:
                src=d/'renders'/(key+'.webp')
                x,digest=data[key]
            assert hashlib.sha256(src.read_bytes()).hexdigest()==digest
            assert Image.open(src).size==(900,900)
            images.append(out.name+'/'+key)
            keys.append(key);features_out.append(x);digests.append(digest);hashes.append(digest)
        groups.append(dict(images=images,family=f'corrective1250-{j+1}',askKeep=True,prompt=False,detail=True,resolution=900,detailHashes=hashes,ranking='tiers'))
    assert len(set(digests))==len(set(keys))==160
    np.savez(d/'full_features.npz',x=features_out,keys=keys,hashes=digests)
    write('groups.json',groups)

def publish():
    (out/'detail').mkdir(parents=True,exist_ok=True)
    anchors=read(d/'anchors.json')
    for p in read(d/'plan.json'):
        a=anchors[p['anchor']]
        for r in p['items']:
            src=root/(a['key'].replace('/','/detail/')+'.webp') if r['kind']=='keeper' else d/'renders'/(r['key']+'.webp')
            shutil.copyfile(src,out/'detail'/src.name)
    shutil.copyfile(d/'groups.json',out/'groups.json')
if __name__=='__main__' and sys.argv[1] in ['edits','select','publish']:
    assert not (out/'groups.json').exists()
    globals()[sys.argv[1]]()
