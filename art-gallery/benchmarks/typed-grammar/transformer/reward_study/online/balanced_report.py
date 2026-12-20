"""Paired comparisons and grouped validation. No policy or production writes."""
from balanced_results import *
import head_comparison1250 as bm
from conflict_images import measure
from concurrent.futures import ThreadPoolExecutor
folders=[old,d]
surveys=['corrective','balanced']
data=[load(f,read(f/'votes.json')) for f in folders]
plans=[read(f/'plan.json') for f in folders]
assert all(len(g)==40 for _,g,*_ in data)
xx=np.vstack([X]+[a[0] for a in data])
gg=np.concatenate([G]+[r[1]+len(X)+160*i for i,r in enumerate(data)])
yy=np.vstack([Y]+[r[2] for r in data])
ww=np.vstack([W]+[r[3] for r in data])
aa,bb=gg.transpose(2,0,1)
family=np.r_[roots,[anchors[p['anchor']]['group'] for plan in plans for p in plan]]
ok=~np.isin(family,reserved)
kind=np.repeat([0,1,2],[len(G),40,40])
ordinary=np.r_[bm.ordinary,np.zeros(80,bool)]&ok
fold=np.random.default_rng(750).permutation(320)[family]%10
bm.G,bm.Y,bm.A,bm.B=gg,yy,aa,bb
delta=xx[aa]-xx[bb]
def stats(m,mask):
    y=yy[mask];w=ww[mask];s=m[mask]
    return dict(correct=int(((y==1)&(s>0)).sum()),strict=int((y==1).sum()),loss=float(np.average(np.logaddexp(0,s)-y*s,weights=w)))
def cos(u,v):return float(u@v/(np.linalg.norm(u)*np.linalg.norm(v)))
def pairs(s,ix):
    r=[]
    for j,p in enumerate(plans[ix]):
        if not p['reserved']:continue
        k=next(i for i,a in enumerate(p['items']) if a['kind']=='keeper')
        t=read(folders[ix]/'votes.json')['votes'][j]['tiers']
        base=len(X)+160*ix+j*4
        for i,a in enumerate(p['items']):
            if a['kind']=='high':r.append((np.sign(t[i]-t[k]),s[base+k]-s[base+i]))
    y,v=np.array(r).T
    return dict(correct=int((y*v>0).sum()),n=int((y!=0).sum()),margin=float(v.mean()),favored=int((v>0).sum()))
models={}
for label,mults in [('Prior',[1,0,0]),('Corrective',[1,1,0]),('Balanced',[1,0,1]),('Balanced ×2',[1,0,2]),('Both',[1,1,1]),('Without low',[1,0,1])]:
    bm.W=ww*np.array(mults)[kind,None]
    if label=='Without low':
        for j,p in enumerate(plans[1]):
            i=len(G)+40+j
            low=next(k for k,r in enumerate(p['items']) if r['kind']=='low')
            bm.W[i,(gg[i]%4==low).any(1)]=0
            bm.W[i]*=5/bm.W[i].sum()
    use=ok&(bm.W.sum(1)>0)
    def fit(mask):return bm.linear(xx,mask,.125,np.zeros(xx.shape[1]))
    u=fit(use)
    s=xx@u
    pred=delta@u
    cv=np.zeros_like(yy)
    for i in range(10):
        held=fold==i
        assert not set(family[held])&set(family[use&~held])
        cv[held]=delta[held]@fit(use&~held)
    if label=='Prior':
        grad=(delta*(ww*(yy-1/(1+np.exp(-cv))))[:,:,None]).sum(1)
        o=grad[ordinary].mean(0)
        conflict=[cos(o,grad[ok&(kind==k)].mean(0)) for k in (1,2)]
        print('cosine',conflict,flush=True)
    result={'ordinary':stats(cv,ordinary),'scores':s[-160:].reshape(40,4).tolist()}
    for i,key in enumerate(surveys):
        mask=(~ok)&(kind==i+1)
        result[key]=stats(pred,mask)
        result[key]['high']=pairs(s,i)
        result[key]['familyLoss']={int(j):stats(pred,mask&(family==j))['loss'] for j in family[mask]}
    models[label]=result
    print(label,result['ordinary'],[(round(result[k]['loss'],4),result[k]['high']) for k in surveys],flush=True)
for name,before in read(d/'evaluation.json').items():
    for model,q in before.items():
        assert abs(q['loss']-models['Prior' if model=='baseline' else model.title()][name]['loss'])<1e-4
for k in surveys:
    a,b=[models[label][k]['familyLoss'] for label in ['Balanced','Corrective']]
    diff=np.array([a[j]-b[j] for j in sorted(a)])
    print(k,'balanced better',sum(diff<0),'CI',np.quantile(np.random.default_rng(99).choice(diff,(20000,10)).mean(1),[.025,.975]))
z=np.load(d/'full_features.npz')
with ThreadPoolExecutor(5) as t:features=np.array(list(t.map(measure,[(out.name+'/'+k,v) for k,v in zip(z['keys'],z['hashes'])])))
rows=[]
for i,(p,v) in enumerate(zip(plans[1],read(d/'votes.json')['votes'])):
    rows.append(dict(held=p['reserved'],images=v['images'],tiers=v['tiers'],kinds=[a['kind'] for a in p['items']],kept=[t['image'] for t in v['keepers'] if t['keep']],area=features[4*i:4*i+4,4].tolist()))
for role in ['low','keeper','high','mutation']:
    print(role,np.mean([r['area'][r['kinds'].index(role)] for r in rows]))
(out/'results.json').write_text(json.dumps(dict(models=models,rows=rows,conflict=conflict),allow_nan=False))
