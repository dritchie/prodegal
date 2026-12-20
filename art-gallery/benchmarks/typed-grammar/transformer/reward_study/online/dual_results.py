"""Evaluate the frozen combined head before fitting a candidate for the next round."""
from pathlib import Path
import json,numpy as np
from tiers import parse_tiers
from rank_solver import solve
import sys
step=int(sys.argv[1]) if len(sys.argv)>1 else 250
assert step in (250,500,750)
d=Path(f'online/dual{step}')
web=Path('../../../../dist/graph-training/rloo')
read=lambda p:json.loads(p.read_text())
v=read(d/'votes.json')
plan=read(d/'plan.json')
g,y,w,k=parse_tiers(v,read(d/'groups.json'),f'prodegal-online-round-dual{step}-tiers-v1')
z=np.load(d/'training.npz')
f=np.load(d/'full_features.npz')
x=np.vstack([z['x'],np.hstack([f['x'],f['sig']])/np.sqrt(2)])
s=x@np.load(d/'head.npz')['weight']
np.testing.assert_allclose(s[-160:],np.load(d/'predictions.npy'),atol=1e-6)
assert len(k)==160 and len(g)==40
anchor=np.array([['anchor' in r for r in p['items']] for p in plan])
kind=np.array([p['kind'] for p in plan])
tiers=np.array([r['tiers'] for r in v['votes']])
t=k[:,1].reshape(40,4)
labels=np.array([[r.get('scores',[0,0]) for r in p['items']] for p in plan])
du=labels.reshape(-1,2)[g[:,:,0]]-labels.reshape(-1,2)[g[:,:,1]]
u=s[-160:][g[:,:,0]]-s[-160:][g[:,:,1]]
direct=anchor.ravel()[g].any(-1)
print('direct',[(anchor.ravel()[g[:,:,j]]&(y==1)).sum() for j in range(2)],(direct&(y==.5)).sum(),'hits',((u>0)&direct&(y==1)).sum(),'again',t[anchor].sum(),'lower',t[tiers>tiers.min(1,keepdims=True)].sum())
for name in np.unique(kind):
 q=kind==name
 print(name,t[q].sum(),(t[q].sum(1)==0).sum(),(u[q][y[q]==1]>0).sum(),(y[q]==1).sum(),(du[q][y[q]==1]>0).sum(0))
print('style current kept,total',[(t[ix][~anchor[ix]].sum(),(~anchor[ix]).sum()) for l in range(5) if (ix:=np.array([p['style']==l for p in plan])).any()])
families=np.r_[z['family'][z['train']],[p.get('family',500+len(z['groups'])-340+i) for i,p in enumerate(plan)]]
assert not set(families)&set(read(Path('online/allkeep1250/reserved.json')))
assert not set(families)&set(z['family'][~z['train']])
G=np.vstack([z['groups'],g+len(z['x'])])
a,b=G.transpose(2,0,1)
Y,W=np.vstack([z['y'],y]),np.vstack([z['w'],w])
def fit(mask,observe=None):
 return solve((x[a[mask]]-x[b[mask]]).reshape(-1,1536),Y[mask].ravel(),W[mask].ravel(),np.full(1536,.125),observe)
def stats(m,mask):
 sel=mask[:,None]&(Y==1)
 return [int((m[sel]>0).sum()),int(sel.sum()),round(float(np.average((np.logaddexp(0,m)-Y*m)[mask],weights=W[mask])),4)]
allsets=np.ones(len(Y),bool)
weight=fit(allsets)
train=(x@weight)[a]-(x@weight)[b]
cv=np.zeros_like(Y)
fold=np.random.default_rng(3250).permutation(600 if step<=500 else 640)[families]%5
paths=[]
for i in range(5):
 test=fold==i
 assert not set(families[test])&set(families[~test])
 path=[]
 def observe(it,u):
  pred=x@u
  gap=pred[a]-pred[b]
  loss=np.logaddexp(0,gap)-Y*gap
  path.append([float(np.average(loss[m],weights=W[m])) for m in [~test,test]])
 pred=x@fit(~test,observe)
 paths.append(path)
 cv[test]=pred[a[test]]-pred[b[test]]
summary=dict(train=stats(train,allsets),cv=stats(cv,allsets),new=stats(cv,np.arange(len(Y))>=len(z["groups"])))
for name,vv in [('before',s),('after',x@weight)]:
 old=read(Path('online/allkeep1250/plan.json'))
 held=np.array([r['reserved'] for r in old])
 h,yy,ww,_=parse_tiers(read(Path('online/allkeep1250/votes.json')),read(Path('online/allkeep1250/groups.json')),'prodegal-online-round-allkeep1250-tiers-v1')
 pred=vv[1600:1760]
 m=pred[h[:,:,0]]-pred[h[:,:,1]]
 sel=held[:,None]&(yy==1)
 summary[name]=[int((m[sel]>0).sum()),int(sel.sum()),float(np.average((np.logaddexp(0,m)-yy*m)[held],weights=ww[held]))]
curve=np.mean([p+[p[-1]]*(max(map(len,paths))-len(p)) for p in paths],axis=0)
summary['curve']=curve.tolist()
print('scaled',[(r,stats(cv*r,allsets)[2]) for r in (.25,.5,.75,1)])
print('min',curve[:,1].argmin(),curve[curve[:,1].argmin()],'final',len(curve)-1,curve[-1], 'fold minima',[np.argmin(np.array(p)[:,1]) for p in paths])
print({k:v for k,v in summary.items() if k!='curve'})
np.savez(d/'refit.npz',weight=weight,x=x,groups=G,targets=Y,weights=W,family=families)
sets=[dict(kind=p['kind'],anchor=anchor[i].tolist(),tiers=r['tiers'],keep=t[i].tolist(),images=r['images'],scores=s[-160:].reshape(40,4)[i].tolist()) for i,(p,r) in enumerate(zip(plan,v['votes']))]
(web/f'dual{step}/votes.json').write_text(json.dumps(dict(summary=summary,sets=sets)))
