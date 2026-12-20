"""Compare data gradients, excluding the ten locked families from every fit."""
import numpy as np,json
import head_comparison1250 as bm
from conflict_images import D,names,root
from corrective import d,read
from tiers import parse_tiers
v=read(d/'votes.json')
plan=read(d/'plan.json')
anchors=read(d/'anchors.json')
g,y,w,_=parse_tiers(v,read(d/'groups.json'),'prodegal-online-round-corrective1250-tiers-v1')
N=len(bm.X)
X=np.vstack([bm.X,np.load(d/'full_features.npz')['x']])
F=np.load(D/'images.npz')
files=F['files'];raw=F['values']
A,B=np.concatenate([bm.G,g+N]).transpose(2,0,1)
Y=np.vstack([bm.Y,y]);W=np.vstack([bm.W,w])
roots=np.r_[bm.roots,[anchors[p['anchor']]['group'] for p in plan]]
new=np.arange(len(A))>=len(bm.G)
available=~np.isin(roots,read(d/'reserved.json'))
ordinary=np.r_[bm.ordinary,np.zeros(len(g),bool)]&available
corr=new&available
prior=~new&available
assert corr.sum()==30 and prior.sum()==263
assert all((not p['reserved'])==c for p,c in zip(plan,corr[-40:]))
role=np.array(['ordinary']*N+[r['kind'] for p in plan for r in p['items']])
between=(role[A]=='high')^(role[B]=='high')
fold=np.random.default_rng(750).permutation(320)[roots]%10
fit=lambda ix:bm.linear(X,ix[:len(bm.G)],.125,np.zeros(X.shape[1]))
diff=X[A]-X[B]
cos=lambda a,b:float((a@b)/(np.linalg.norm(a)*np.linalg.norm(b)))
def delta(t):
    return W*(Y-1/(1+np.exp(-t)))
def gradients(t):
    return (delta(t)[:,:,None]*diff).sum(1)
def compare(gs):
    return cos(gs[ordinary].mean(0),gs[corr].mean(0))
def bounds(gs):
    # Jointly resample whole root families, retaining every related set.
    rng=np.random.default_rng(612)
    ix=np.unique(roots[available]);L=len(ix)
    weights=rng.multinomial(L,np.ones(L)/L,size=3000)
    def boot(m):
        sums=np.zeros((320,X.shape[1]))
        np.add.at(sums,roots[m],gs[m])
        v=weights@sums[ix]
        return v/np.linalg.norm(v,axis=1)[:,None]
    return [float(np.mean((boot(ordinary)*boot(corr)).sum(1)<0))]
pre=fit(prior)
zero=np.zeros_like(Y)
cv=np.zeros_like(Y)

for j in range(10):
    test=fold==j
    u=fit(prior&~test)
    cv[test]=diff[test]@u

obs={}
for name,t in [('initial',zero),('crossfit',cv),('fitted',diff@pre)]:
    gs=gradients(t)
    obs[name]=[compare(gs),*bounds(gs)]
    print(name,obs[name])
gs=gradients(cv)
o=gs[ordinary].mean(0);c=gs[corr].mean(0)
print('n',ordinary.sum(),corr.sum(),'per set negative',sum(gs[corr]@o<0))
parts={}
for name,m in [('Keeper vs high',between&((role[A]=='keeper')|(role[B]=='keeper'))),('Edit vs high',between&((role[A]=='mutation')|(role[B]=='mutation'))),('High vs high',(role[A]=='high')&(role[B]=='high')),('Keeper vs edit',~between&(role[A]!='high'))]:
    u=(delta(cv)[corr,:,None]*diff[corr]*m[corr,:,None]).sum(1).mean(0)
    parts[name]=[cos(o,u),float(o@u/(o@c))]
print(parts)
D0=raw[A]-raw[B]
scale=np.sqrt((D0[ordinary]**2).mean((0,1)))
Z=D0/scale
def stats(ix):
    return Z[ix][Y[ix]==1].mean(0)
# Fit directions using only earlier, non-reserved ordinary sets.
def projection(z):
    a=z[ordinary].reshape(-1,z.shape[-1])
    b=diff[ordinary].reshape(-1,X.shape[1])
    q=np.linalg.qr((a.T@b).T)[0]
    remove=lambda u:u-(u@q)@q.T
    return [float((o@q)@(c@q)/(o@c)),cos(remove(o),remove(c))]
blocks={'Brightness and clipping':[0,11,12],'Color':[2,3],'Detail coverage':[4,5],'Contrast and texture':[1,6,7,8],'Direction and symmetry':[9,10],'All measured features':list(range(len(names)))}
features={name:[float(stats(ordinary)[i]),float(stats(corr)[i]),*projection(Z[:,:,[i]])] for i,name in enumerate(names)}
for k,r in features.items():print(k,np.round(r,3))
blocks={k:projection(Z[:,:,ix]) for k,ix in blocks.items()}
print(blocks)

np.savez(D/'analysis.npz',cv=cv,gs=gs,delta=delta(cv),labels=Y,ordinary=ordinary,corr=corr)
(D/'stats.json').write_text(json.dumps(dict(obs=obs,parts=parts,features=features,blocks=blocks,counts=[int(ordinary.sum()),int(corr.sum()),int((gs[corr]@o<0).sum())])))
def rates(m):
    result=[]
    for i in [4,1,6,0,2]:
        t=D0[m,:,i][Y[m]==1]
        result.append([int((t>0).sum()),int((t==0).sum()),len(t)])
    return result
rounds=[]
for name,left,right in [('Initial',0,40),('250',40,80),('500',80,120),('750',120,160),('Adaptive 750',160,200),('1000',210,250),('1250',260,300)]:
    m=ordinary&(A[:,0]//4>=left)&(A[:,0]//4<right)
    rounds.append(dict(name=name,n=int(m.sum()),rates=rates(m),cos=cos(gs[m].mean(0),c),start=cos(gradients(zero)[m].mean(0),gradients(zero)[corr].mean(0))))
print('rounds',[(a['name'],a['rates'][0],round(a['start'],2)) for a in rounds])
print('rates',rates(ordinary),rates(corr))
for name,m in [('ordinary',ordinary),('corrective',corr)]:
 for k in (4,1,6):
    l=raw[A[m],k];r=raw[B[m],k]
    print(name,k,'strict winner/loser',l[Y[m]==1].mean(),r[Y[m]==1].mean())
# Match comparison mix by low and high active area. Keep strict decisions only.
def cells(m,k,bins):
    a=raw[A[m],k];b=raw[B[m],k];ok=(Y[m]==1)&(a!=b)
    lo=np.digitize(np.minimum(a,b),bins);hi=np.digitize(np.maximum(a,b),bins)
    return {(i,j):[int((a[q]>b[q]).sum()),int(q.sum())] for i in range(len(bins)+1) for j in range(i,len(bins)+1) if (q:=(lo==i)&(hi==j)&ok).any()}
for k,bins in [(4,[.25,.5,.75]),(1,[.05,.10,.15]),(6,[.015,.03,.06])]:
    a,b=cells(ordinary,k,bins),cells(corr,k,bins)
    common=[j for j in b if j in a]
    print('matched',k,sum(a[j][0]/a[j][1]*b[j][1] for j in common),sum(b[j][0] for j in common),sum(b[j][1] for j in common))
    if k==4:print(a,b)
# Decompose earlier gradients into the direction that selected the challenges
# and its orthogonal complement.
def proj(v):
    q=v/np.linalg.norm(v)
    return [float((o@q)*(c@q)/(o@c)),cos(o-(o@q)*q,c-(c@q)*q)]
print('prior direction',proj(pre))
print('mean norms',np.linalg.norm(o),np.linalg.norm(c))
cases=[]
for i in np.flatnonzero(corr):
    p=plan[i-len(bm.G)]
    a=anchors[p['anchor']]
    k=a['slot']
    s=int(np.flatnonzero(bm.which==k//4)[0])
    assert ordinary[s] and roots[i]==roots[s]
    prior_losers=B[s][(A[s]==k)&(Y[s]==1)]
    keeper=int(next(j for j in range(int(A[i,0]//4)*4,int(A[i,0]//4)*4+4) if role[j]=='keeper'))
    assert np.allclose(X[keeper],X[k],atol=.0001)
    alts=[j for j in range(keeper//4*4,keeper//4*4+4) if role[j]=='high']
    t=v['votes'][i-len(bm.G)]['tiers']
    cases.append(dict(group=i-len(bm.G)+1,keeper=k,losers=prior_losers.tolist(),high=alts,
        pref=[int(np.sign(t[j%4]-t[keeper%4])) for j in alts],cosine=cos(gs[s],gs[i])))
print('paired',len(cases),sum(r['cosine']<0 for r in cases),np.median([r['cosine'] for r in cases]))
for i in [4,1,6]:
 print('keeper comparison',i,np.mean([[raw[r['losers'],i].mean(),raw[r['keeper'],i],raw[r['high'],i].mean()] for r in cases if r['losers']],0))
print('bridge',[r['group'] for r in cases if r['losers'] and raw[r['losers'],4].mean()<raw[r['keeper'],4]<raw[r['high'],4].mean() and sum(r['pref'])==2])
print('per-pair by type')
for m in [corr,ordinary]:
 for cond in [between,~between]:
    ix=m[:,None]&cond&(Y==1)
    if ix.any():print(ix.sum(),(D0[:,:,4][ix]>0).sum(),(D0[:,:,4][ix]==0).sum())
originals=np.isin(roots,roots[corr])&ordinary
print('overlap',originals.sum(),cos(gs[ordinary&~originals].mean(0),c),cos(gs[originals].mean(0),c))
print('eligible',len([x for x in cases if x['losers']]))
print('matched direct')
for i in [4,1,6]:
 print(i,sum(raw[r['keeper'],i]>raw[r['losers'],i].mean() for r in cases if r['losers']),sum(raw[r['keeper'],i]<raw[r['high'],i].mean() for r in cases))
def familycheck(gs):
    # Compare each correction with the mean ordinary update from other families.
    vals=[]
    for i in np.flatnonzero(corr):
        vals.append(cos(gs[i],gs[ordinary&(roots!=roots[i])].mean(0)))
    return sum(v<0 for v in vals),np.median(vals)
print('unrelated',familycheck(gs))
from PIL import Image
sheet=Image.new('RGB',(720,150*len(cases)),'#777')
for i,r in enumerate(cases):
    for j,k in enumerate([*r['losers'][:1],r['keeper'],*r['high']]):
        im=Image.open(root/(files[k].replace('/','/detail/')+'.webp'))
        sheet.paste(im.resize((145,145)),(150*j,150*i))
sheet.resize((360,75*len(cases))).save(D/'check.jpg',quality=92)
print([r['group'] for r in cases])
# Exact shared-image term: center embeddings on earlier ordinary images, then
# drop only the original keeper contribution from both set gradients.
def paired_check(x,grad,t):
    center=x[np.unique(np.r_[A[ordinary],B[ordinary]])].mean(0)
    def omitted(i,k):
        signed=(A[i]==k).astype(int)-(B[i]==k)
        return grad[i]-(x[k]-center)*(signed@delta(t)[i])
    paired=[]
    for r,i in zip(cases,np.flatnonzero(corr)):
        k=r['keeper'];s=int(np.flatnonzero(bm.which==k//4)[0])
        j=next(l for l in range(int(A[i,0]//4)*4,int(A[i,0]//4)*4+4) if role[l]=='keeper')
        paired.append(cos(omitted(s,k),omitted(i,j)))
    return paired
p=paired_check(X,gs,cv)
print('removed',sum(x>0 for x in p),np.median(p))
encoders={}
for enc in ['TIPS','SigLIP2','DINOv2','Combined']:
    if enc=='TIPS':xx=X
    else:
        key='SigLIP2' if enc=='Combined' else enc
        xx=np.vstack([np.load(folder/'features.npz')[key][:,1] for folder in (bm.D,d)]).astype(float)
        xx/=np.linalg.norm(xx,axis=1,keepdims=True)
        if enc=='Combined':xx=np.hstack([X,xx])/np.sqrt(2)
    zz=xx[A]-xx[B]
    pred=np.zeros_like(Y)
    for j in range(10):
        ix=fold==j
        u=bm.linear(xx,(prior&~ix)[:len(bm.G)],.125,np.zeros(xx.shape[1]))
        pred[ix]=zz[ix]@u
    gg=(delta(pred)[:,:,None]*zz).sum(1)
    encoders[enc]=[cos(gg[ordinary].mean(0),gg[corr].mean(0)),int(familycheck(gg)[0])]
print(encoders)
# Selection direction from unlabelled candidate roles alone
role_gap=np.array([X[4*j:4*j+4][role[4*j:4*j+4]=='high'].mean(0)-X[4*j:4*j+4][role[4*j:4*j+4]!='high'].mean(0) for j in (A[corr,0]//4)])
print('role similarity',cos(c,-role_gap.mean(0)))
print('no ties',cos(*[((delta(cv)*(Y==1))[:,:,None]*diff).sum(1)[m].mean(0) for m in (ordinary,corr)]))
lab=gradients(zero)[corr].mean(0)
fraction=float(o@(c-lab)/(o@c))
print('score component',fraction,'label',1-fraction,'neutral',cos(o,c-lab))
print('area quantile',np.quantile([r['cosine'] for r in cases],[0,.5,1]))
print('other losses',[(r['group'],r['pref']) for r in cases if min(r['pref'])<0])
def describe(j):
    return dict(src=str(files[j]),area=float(raw[j,4]),contrast=float(raw[j,1]),edge=float(raw[j,6]))
for r,removed in zip(cases,p):
    r['removed']=removed
    r['group']=int(r['group'])
    r['keeper']=describe(r['keeper'])
    r['losers']=[describe(j) for j in r['losers']]
    r['high']=[describe(j) for j in r['high']]
dest=root/'conflict1250'
dest.mkdir(exist_ok=True)
data=read(D/'stats.json')
data.update(cases=cases,rounds=rounds,encoders=encoders,rates=[rates(ordinary),rates(corr)],scorePart=fraction)
(dest/'data.json').write_text(json.dumps(data,allow_nan=False))
