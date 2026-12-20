"""Summarize the completed pilot separately from the policy comparison."""
from keeper_results import paths,validate,fit_tiers
from pathlib import Path
import json,numpy as np
read=lambda p:json.loads(p.read_text())
import sys
step=int(sys.argv[1]) if len(sys.argv)>1 else 750
d,out=paths(step)
export=read(d/'votes.json')
x,g,y,w,_=validate(export,step)
h=np.load(f'online/fresh{step+250}/prior.npz')
assert np.array_equal(h['groups'][-len(g):],g+len(h["x"])-len(x))
def metrics(m,y,w):
    return dict(correct=int((m[y==1]>0).sum()),strict=int((y==1).sum()),loss=float(np.average(np.logaddexp(0,m)-y*m,weights=w)))
a,b=g.transpose(2,0,1)
scores=np.load(d/'predictions.npz')['review']
result={'pilot':metrics(scores[a]-scores[b],y,w)}
G,Y,W,X=[h[k] for k in ['groups','targets','weights','x']]
a,b=G.transpose(2,0,1)
delta=X[a]-X[b]
result['train']=metrics(delta@h['weight'],Y,W)
# Keep the anchor's original set and its follow-up in the same fold.
plan=read(d/'plan.json')
anchors=read(d/'anchors.json')
fold=np.random.default_rng(750).permutation(len(X)//4)%10
def assign_folds(checkpoint,offset):
    folder,_=paths(checkpoint)
    original=read(folder/'anchors.json')
    for i,group in enumerate(read(folder/'plan.json')):
        a=original[group[0]['anchor']]
        start=40*(a['step']//250) if checkpoint==750 else offset-40
        fold[offset+i]=fold[start+a['group']-1]
assign_folds(750,200)
if step>=1000:assign_folds(1000,250)
if step==1250:
    for i,group in enumerate(plan):
        a=anchors[group[0]['anchor']]
        fold[300+i]=fold[a['trainingGroup'] if a.get('challenge') else 260+a['group']-1]
rows=[]
for i,(v,p) in enumerate(zip(export['votes'],plan,strict=True)):
    anchor=anchors[p[0]['anchor']]
    rows.append(dict(anchor=anchor['key'],images=v['images'],tiers=v['tiers'],kinds=[r['kind'] for r in p],
                kept=[t['image'] for t in v['keepers'] if t['keep']],scores=scores[4*i:4*i+4].tolist()))
fold=fold[G[:,0,0]//4]
cv=np.empty_like(Y)
for j in range(10):
    train=fold!=j
    cv[~train]=delta[~train]@fit_tiers(X,G[train],Y[train],W[train],l2=float(h['l2']))
from keeper_challenge import summarize
result['challenges']=summarize(rows)
result['cv']=metrics(cv,Y,W)
print(result,len(G),int((Y==.5).sum()))
(out/'results.json').write_text(json.dumps(dict(**result,rows=rows),allow_nan=False))
