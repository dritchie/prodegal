"""Color-independent contrast and spatial variety diagnostics on the entire batch."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[2]/'dist/atelier/runs'
for run in sys.argv[1:]:
 rows=[]
 for i in range(64):
  with Image.open(root/run/f'{i:02}.png') as im:
   assert im.size==(900,900)
   a=np.asarray(im.convert('L').resize((128,128)),float)/255
  energy=[]
  for k in [1,2,4,8,16,32]:
   b=a.reshape(128//k,k,128//k,k).mean((1,3))
   energy.append(np.mean(np.abs(np.diff(b)))+np.mean(np.abs(np.diff(b,axis=0))))
  rows.append([a.std(),*energy])
 x=np.array(rows)
 # Compare relative contributions from six octaves independent of contrast.
 y=x[x[:,0]>=.04,1:]
 y/=y.sum(axis=1,keepdims=True).clip(1e-8)
 d=np.abs(y[:,None]-y).sum(axis=-1)/2
 print(run,'low contrast',np.where(x[:,0]<.04)[0],'median scale distance',round(float(np.median(d[np.triu_indices(len(y),1)])),3))
