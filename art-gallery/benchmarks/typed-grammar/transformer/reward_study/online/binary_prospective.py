"""Evaluate the step-500 frozen heads without refitting, after a future ballot."""
from pathlib import Path
import json,sys,numpy as np
from tiers import parse_tiers
step=int(sys.argv[1])
assert step>=750
d=Path(f'online/dual{step}')
read=lambda p:json.loads(p.read_text())
manifest=read(d/'groups.json')
v=read(d/'votes.json')
_,_,_,k=parse_tiers(v,manifest,f'prodegal-online-round-dual{step}-tiers-v1')
plan=read(d/'plan.json')
f=np.load(d/'full_features.npz')
assert list(f['hashes'])==[h for g in manifest for h in g['detailHashes']]
model=np.load('online/binary500/frozen.npz')
x=np.hstack([f['x'],f['sig']])/np.sqrt(2)
s=x@model['weights']+model['bias']
ix,y=k.T
novel=np.array(['anchor' not in r for g in plan for r in g['items']])[ix]
for tag,q in [('new',novel),('random',np.array([g['kind']=='random' for g in plan])[ix//4])]:
    print(tag,q.sum(),y[q].sum())
    if len(np.unique(y[q]))<2:continue
    for name,u in zip(model['labels'],s[ix].T):
        diff=u[q&(y==1),None]-u[q&(y==0)]
        print(name,'auc',((diff>0)+.5*(diff==0)).mean(),'logloss',(np.logaddexp(0,u[q])-y[q]*u[q]).mean())
