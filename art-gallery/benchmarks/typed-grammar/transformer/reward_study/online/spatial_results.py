"""Paired comparisons of equal-budget fits. Epoch selection uses only ordinary validation."""
from pathlib import Path
import json,numpy as np
import head_comparison1250 as bm
D=Path('online/spatial1250')
root=Path('../../../../dist/graph-training/rloo')
dest=root/'spatial1250'
dest.mkdir(exist_ok=True)
z=np.load(D/'split.npz')
x,g,y,w,ok,kind,ordinary,fold,family=[z[k] for k in ('x','g','y','w','ok','kind','ordinary','fold','family')]
a,b=g.transpose(2,0,1)
bm.G,bm.Y,bm.W=g,y,w
bm.A,bm.B=a,b
def control(label,features):
    path=D/(label+'.npz')
    if not path.exists():
        pred=[]
        for j in [-1,*range(10)]:
            u=bm.linear(features,ok&(fold!=j),.125,np.zeros(features.shape[1]))
            s=features@u
            pred.append(s[a]-s[b])
        np.savez(path,full=pred[0],cv=np.stack(pred)[1+fold,np.arange(len(g))])
    r=np.load(path)
    return r['full'],r['cv']
def stats(m,mask):
    t=y[mask];s=m[mask];wt=w[mask]
    return dict(hits=int(((t==1)&(s>0)).sum()),n=int((t==1).sum()),loss=float(np.average(np.logaddexp(0,s)-s*t,weights=wt)))
def per_set(m):
    return ((np.logaddexp(0,m)-m*y)*w).sum(1)/w.sum(1)
def read(p):return json.loads(p.read_text())
roles=np.full(len(x),'history',dtype='U10')
images={}
for i,s in enumerate(['corrective1250','balanced1250']):
    for j,p in enumerate(read(Path('online')/s/'plan.json')):
        for k,item in enumerate(p['items']):
            ix=1280+160*i+j*4+k
            roles[ix]=item['kind']
            images[ix]='online-'+s+'/detail/'+item['key']+'.webp'
sign=(roles[a]=='keeper').astype(int)-(roles[b]=='keeper').astype(int)
direct=(sign!=0)&((roles[a]=='high')|(roles[b]=='high'))
target=direct&(y==1)
assert target[~ok].sum()==20 and direct[~ok].sum()==30
def summary(m,cv):
    r={key:stats(m,mask) for key,mask in [('train',ok),('corrective',~ok&(kind==1)),('balanced',~ok&(kind==2)),('reserved',~ok&(kind!=0))]}
    r['ordinary']=stats(cv,ordinary)
    for name,ma in [('fit',ok),('transfer',~ok)]:
        ix=target&ma[:,None]
        r[name]=dict(n=int(ix.sum()),hits=int((m[ix]>0).sum()),keeper=int((m[ix]*sign[ix]>0).sum()))
    return r
sig=np.load(D/'pooled.npy').astype(float)
models={}
pred={}
def record(key,m,cv,**kwargs):
    pred[key]=(m,cv)
    models[key]=dict(**summary(m,cv),**kwargs)
    r=models[key]
    print(key,kwargs.get('epoch','-'),*[f"{r[k]['hits']}/{r[k]['n']}"+(' %.3f'%r[k]['loss'] if 'loss' in r[k] else '') for k in ('ordinary','corrective','balanced','fit','transfer')],flush=True)
for key,f in [('TIPS',x),('SigLIP2',sig),('Combined',np.hstack([x,sig])/np.sqrt(2))]:
    record(key,*control(key,f))
assert models['TIPS']['ordinary']['hits']==669 and models['TIPS']['transfer']['hits']==3
for key in ['pair','spatial','scalar','lora','slow','fine']:
    paths=[D/f'{key}-{seed}.npz' for seed in (37,41,43)]
    if not all(p.exists() for p in paths):continue
    raw=[np.load(p) for p in paths]
    full,cv=[np.mean([r[name] for r in raw],0,dtype=float) for name in ('full','cv')]
    curve=[summary(m,c) for m,c in zip(full,cv)]
    best=np.argmin([r['ordinary']['loss'] for r in curve])
    record(key,full[best],cv[best],epoch=[1,2,4,8,16][best],curve=curve,
           seeds=[summary(r['full'][best],r['cv'][best])['transfer']['hits'] for r in raw])
    print('loss',[(round(r['ordinary']['loss'],3),r['transfer']['hits'],r['fit']['hits']) for r in curve])
if len(models)==9:
    pairs=[]
    for i,j in zip(*np.where(direct&~ok[:,None])):
        k,t=(a[i,j],b[i,j]) if sign[i,j]==1 else (b[i,j],a[i,j])
        pairs.append(dict(family=int(family[i]),ballot=int(kind[i]),group=int(k%160//4+1),keeper=images[k],alternative=images[t],
           vote=int(sign[i,j] if y[i,j]==1 else 0),margin={key:float(m[i,j]*sign[i,j]) for key,(m,cv) in pred.items()}))
    for key,ref in [('fine','pair'),('slow','scalar'),('spatial','pair'),('lora','scalar'),('spatial','TIPS'),('lora','TIPS')]:
        ix=~ok&(kind!=0)
        diff=per_set(pred[key][0])-per_set(pred[ref][0])
        diffs=np.array([diff[ix&(family==f)].mean() for f in np.unique(family[ix])])
        print(key,ref,'held loss delta',diffs.mean(),np.quantile(np.random.default_rng(42).choice(diffs,(20000,10)).mean(1),[.025,.975]))
    (dest/'data.json').write_text(json.dumps(dict(models=models,pairs=pairs),allow_nan=False))
