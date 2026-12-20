"""Offline L2 sweep with repeated grouped splits and fixed diagnostic ballots."""
from pathlib import Path
import json,numpy as np
from rank_solver import solve
from tiers import parse_tiers
base=Path('online')
d=base/'reg500'
web=Path('../../../../dist/graph-training/rloo/reg500')
for path in [d,web]:path.mkdir(exist_ok=True)
read=lambda p:json.loads(p.read_text())
z=np.load(base/'dual500/refit.npz')
X,G,Y,W,F=[z[k] for k in ('x','groups','targets','weights','family')]
A,B=G.transpose(2,0,1)
D=(X[A]-X[B]).reshape(-1,X.shape[1])
reserved=read(base/'allkeep1250/reserved.json')
assert not set(F)&set(reserved)
assert len(F)==420 and (Y==1).sum()==1723
role=np.full(len(X),'',dtype='<U10')
for offset,name in [(1280,'corrective1250'),(1440,'balanced1250'),(1600,'allkeep1250'),(1760,'dual250'),(1920,'dual500')]:
    plan=read(base/name/'plan.json')
    for i,p in enumerate(plan):
        for j,r in enumerate(p['items']):
            role[offset+4*i+j]=r['kind'] if offset<1600 else ('keeper' if 'anchor' in r else 'high' if p['kind']=='keeper' else p['kind'])
hard=((role[A]=='keeper')&(role[B]=='high'))|((role[A]=='high')&(role[B]=='keeper'))
old=base/'allkeep1250'
h,hy,hw,_=parse_tiers(read(old/'votes.json'),read(old/'groups.json'),'prodegal-online-round-allkeep1250-tiers-v1')
held=np.array([p['reserved'] for p in read(old/'plan.json')])
ha,hb=h[held].transpose(2,0,1)+1600
assert not np.intersect1d(G,h[held]+1600).size
hdirect=(role[ha]=='keeper')|(role[hb]=='keeper')
seeds=range(3250,3255)
splits=[np.random.default_rng(seed).permutation(600)[F]%5 for seed in seeds]
def fit(mask,reg):
    take=mask.repeat(6)
    return solve(D[take],Y[mask].ravel(),W[mask].ravel(),np.full(X.shape[1],reg))
def sweep():
    for reg in [.03125,.0625,.125,.25,.5,1.,2.,4.,8.,16.,32.,64.]:
        out=d/f'{reg:g}.npz'
        if out.exists():continue
        weight=fit(np.ones(len(F),bool),reg)
        cv=np.zeros((len(splits),*Y.shape))
        for j,fold in enumerate(splits):
            for i in range(5):
                test=fold==i
                assert not set(F[test])&set(F[~test])
                s=X@fit(~test,reg)
                cv[j,test]=s[A[test]]-s[B[test]]
        if reg==.125:
            np.testing.assert_allclose(weight,z['weight'],atol=1e-6)
            assert ((cv[0]>0)&(Y==1)).sum()==1045
        print(reg,((cv>0)&(Y==1)).sum((1,2)),np.mean((np.logaddexp(0,cv)-Y*cv)*W)*1.2,flush=True)
        np.savez(out,weight=weight,cv=cv)
if __name__=='__main__':sweep()

def report():
    from collections import defaultdict
    studies='fresh00 blind250 blind500 blind750 adaptive750 keeper750 blind1000 keeper1000 blind1250 keeper1250 corrective1250 balanced1250 allkeep1250 dual250 dual500'.split()
    hs=np.concatenate([np.load(base/n/'full_features.npz')['hashes'] for n in studies])
    rev=defaultdict(set)
    for group,f in zip(G,F):
        for i in np.unique(group):rev[hs[i]].add(f)
    assert all(len(v)==1 for v in rev.values()) and not set(hs[h[held]+1600].ravel())&set(rev)
    audit=read(web.parent/'dual500/trends/data.json')['rows']
    features={}
    for b in range(3):
        z=np.load(base/'dual500'/f'500-{b}.npz')
        features.update({f'500-{b}-{i}':v for i,v in zip(z['valid'],z['tips'])})
    draws=np.stack([features[r['name']] for r in audit])
    strict=Y==1
    oldcv=np.load(d/'0.125.npz')['cv']
    baseline=draws@np.load(d/'0.125.npz')['weight']
    orig=set(baseline.argsort()[-40:])
    rows=[]
    families,inv=np.unique(F,return_inverse=True)
    boot=np.random.default_rng(500).multinomial(len(families),np.full(len(families),1/len(families)),size=5000)
    def interval(delta,mask):
        count=boot@np.bincount(inv,weights=mask.sum(1))
        num=boot@np.bincount(inv,weights=(delta.mean(0)*mask).sum(1))
        return np.quantile(num[count>0]/count[count>0],[.025,.975]).tolist()
    loss=lambda m:np.logaddexp(0,m)-Y*m
    for path in sorted(d.glob('*.npz'),key=lambda p:float(p.stem)):
        reg=float(path.stem)
        z=np.load(path)
        cv=z['cv']
        s=X@z['weight']
        tr=s[A]-s[B]
        u=s[ha]-s[hb]
        pred=draws@z['weight']
        ids=pred.argsort()[::-1][:40]
        correct=(cv>0).astype(float)
        delta=correct-(oldcv>0)
        def pct(mask):return float(correct[:,mask].mean()*100)
        def stats(gap):return float(np.mean(np.sum(loss(gap)*W,axis=(-1,-2))/W.sum()))
        hmask=hdirect&(hy[held]==1)
        row=dict(reg=reg,train=stats(tr),loss=stats(cv),accuracy=pct(strict),hard=pct(strict&hard),
            others=pct(strict&~hard),latest=pct(strict&hard&(A>=1920)),
            reserved=int((u[hy[held]==1]>0).sum()),direct=int((u[hmask]>0).sum()),
            picks=int(((u[hmask]>0)==(role[ha][hmask]=='keeper')).sum()),
            heldloss=float(np.average(np.logaddexp(0,u)-hy[held]*u,weights=hw[held])),
            overlap=len(orig.intersection(ids)),corr=float(np.corrcoef(baseline,pred)[0,1]),
            active=float(np.median([audit[i]['active'] for i in ids])),
            picks40=[audit[i]['name'] for i in ids],ci=interval(delta,strict&hard),
            allci=interval(delta,strict),lossci=interval(loss(cv)-loss(oldcv),W),
            splitloss=[stats(c) for c in cv],scale=stats(oldcv*np.std(cv[:,strict])/np.std(oldcv[:,strict])))
        rows.append(row)
        print(path.stem,*[round(row[k],4) for k in 'loss accuracy hard others latest reserved direct picks heldloss overlap active scale'.split()])
    (web/'data.json').write_text(json.dumps(rows,allow_nan=False))
if __name__=='__main__':report()
