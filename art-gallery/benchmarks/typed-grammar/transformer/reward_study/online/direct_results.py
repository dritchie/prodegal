"""Verify the locked 1750/3620 ballot and evaluate its original 22 predictions."""
from pathlib import Path
from math import comb,hypot
import re
from floor_direct import base,dest,json,np,hashlib,Image,sp,save
from keeper_losses import sigmoid,evaluate
def read(p):return json.loads(p.read_text())
def run(voted):
    p=read(base/'plan.json')
    z=np.load(base/'scores.npz')
    assert len(p)==1500 and len(set(z['hashes']))==1500 and z['logits'].shape==(22,1500)
    assert list(z['hashes'])==[r['sha'] for r in p]
    assert read(dest/'manifest.json')==[dict(id=i,file=r['digest'],sha=r['sha']) for i,r in enumerate(p)]
    for r in p:
        f=dest/(r['digest']+'.webp')
        assert hashlib.sha256(f.read_bytes()).hexdigest()==r['sha']
    if not voted:return
    v=read(Path.home()/'Downloads/keeper-blind-direct1750-3620-1500.json')
    assert v['study']=='keeper-blind-direct1750-3620-v2' and v['hashes']==list(z['hashes'])
    assert v['viewed']==list(range(1500)) and set(v['keepers'])<=set(v['viewed']) and len(set(v['keepers']))==len(v['keepers'])
    save(base/'votes.json',v)
    y=np.isin(np.arange(1500),v['keepers']).astype(float)
    masks=[np.array([r['policy']==s for r in p]) for s in (1750,3620)]
    assert all(m.sum()==750 for m in masks)
    a,b=[int(y[m].sum()) for m in masks]
    q,u=a/750,b/750
    def ci(x):
        w=1.96**2/750
        return (x+w/2+np.array([-1,1])*np.sqrt(w*x*(1-x)+w*w/4))/(1+w)
    interval=[u-q-hypot(u-ci(u)[0],ci(q)[1]-q),u-q+hypot(ci(u)[1]-u,q-ci(q)[0])]
    fisher=min(1,2*sum(comb(750,k)*comb(750,a+b-k) for k in range(min(a,b)+1))/comb(1500,a+b))
    print(a,b,interval,fisher)
    ids={};sig={}
    for f in base.glob('*-3?.npz'):
        batch=read(f.with_suffix('.json'))
        with np.load(f) as t:
            for i,x in zip(t['valid'],t['sig'],strict=True):
                name=f'{f.stem}-{i}'
                ids[name]=batch['ids'][i];sig[name]=x
    codes=json.loads(sp.check_output(['node','online/trend_decode.mjs'],input=json.dumps([ids[r['name']] for r in p]).encode()))
    features=np.array([sig[r['name']] for r in p],float)
    nn=np.zeros(len(p))
    for m in masks:
        dist=1-features[m]@features[m].T
        np.fill_diagonal(dist,2)
        nn[m]=np.partition(dist,4)[:,:5].mean(1)
    rows=[]
    for i,(r,code) in enumerate(zip(p,codes,strict=True)):
        lines=code.splitlines()[:-1]
        ops=sorted(set(re.sub(r'\d+$','',l.split('=')[1].split('(')[0]) for l in lines))
        depth=[]
        for l in lines:depth.append(1+max([depth[int(j)] for j in re.findall(r'@(\d+)',l)],default=0))
        with Image.open(dest/(r['digest']+'.webp')) as im:
            x=np.asarray(im.convert('RGB').resize((192,192),Image.Resampling.BOX),float)/255
        light=x@np.array([.2126,.7152,.0722])
        rows.append(dict(number=i+1,policy=r['policy'],file=r['digest'],keep=bool(y[i]),nodes=len(lines),depth=depth[-1],ops=ops,code=code,nn=nn[i],contrast=light.std(),chroma=np.ptp(x,axis=2).mean(),edge=np.hypot(*np.gradient(light)).mean()))
    models=[]
    for name,l in zip(z['names'],z['logits']):
        stats=[evaluate(y[m],l[m]) for m in [*masks,np.ones(len(p),bool)]]
        models.append(dict(name=str(name),scores=sigmoid(l).tolist(),stats=stats))
        if name.startswith(('Floor 1750','Floor 3620','through-1000 linear')):
            print(name,np.round([[s[k] for k in ['expected','ap','auc','loss']] for s in stats],4))
    save(dest/'results.json',dict(rows=rows,models=models,interval=interval,fisher=fisher))
