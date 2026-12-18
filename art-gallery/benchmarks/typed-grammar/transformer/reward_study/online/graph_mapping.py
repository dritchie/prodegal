"""Attribute differences in out-of-sample losses to within vs across-family pairs."""
from pathlib import Path
from adaptive import families
import json,numpy as np
d=Path('online/feedback')
root=Path('../../../../dist/graph-training/rloo')
s=json.loads((d/'report.json').read_text())
z=np.load(d/'graph-margins.npz')
pairs=[]
g=np.load(d/'head.npz')['groups']
tags=np.zeros(len(np.load(d/'train.npy')),int)
offset=7*160
for study in s['studies']:
    folder=Path('online')/study['study']
    plan=json.loads((folder/'plan.json').read_text())
    tags[offset:offset+160]=families(folder,[k for row in plan for k in row['files']])
    offset+=160
assert offset==len(tags)
a,b=tags[g[-len(z['TIPS|0|1.0']):]].transpose(2,0,1)
assert (a[-33:]==b[-33:]).all()
loss=lambda x:np.logaddexp(0,-x)
for reg in ['1.0','0.25']:
    base='TIPS|0|'+reg
    if base not in z:continue
    for key in ['Layer 4 · nodes|0.1|'+reg,'Operation counts|0.1|'+reg]:
        if key not in z:continue
        print(key)
        for label,mask in [('cross mapping',(a>0)!=(b>0)),('both mapped',(a>0)&(b>0)),('neither',(a==0)&(b==0))]:
            for sl in (slice(None,-33),slice(-33,None)):
                u=z[base][sl][mask[sl]]
                v=z[key][sl][mask[sl]]
                if len(u):print(label,len(u),round(loss(u).mean(),4),round(loss(v).mean(),4),int((u>0).sum()),int((v>0).sum()))
