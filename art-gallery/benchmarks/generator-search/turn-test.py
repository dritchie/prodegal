from pathlib import Path
import numpy as np
from PIL import Image
import json
r=Path('../../dist/atelier/runs')
v,u=np.mgrid[0:900,0:900]-449.5
inside=(np.abs(v-u)<=450*2**.5)&(np.abs(u+v)<=450*2**.5)
totals=[]
for i in range(64):
 if (r/'STOP').exists(): raise SystemExit(2)
 a,b,c=[np.asarray(Image.open(r/d/f'{i:02}.png')) for d in ('turnClamp','turnDirect','turnMirror')]
 diff=(a!=b).any(2)
 stats=[int(diff[inside].sum()),int(diff[~inside].sum()),int((a!=c).any(2)[inside].sum())]
 totals.append(stats)
 if i<2:print(i,stats)
print(np.sum(totals,axis=0),inside.sum()*64)
print('exact centers',sum(1 for t in totals if not t[0]))
assert not any(t[0] for t in totals[:2])
