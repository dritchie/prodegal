import numpy as np,sys,io,zipfile
from pathlib import Path
from PIL import Image
from functools import lru_cache
@lru_cache(8)
def archive(p):return zipfile.ZipFile(p)
files=[]
for j,name in enumerate(['grammar_bench','grammar_active','grammar_active2','grammar_active3']):
    ids=np.load(Path(name)/('labels.npz' if j else 'split.npz'))['ids']
    files.extend((f'{name}/{i//256:03}.zip','224/'+str(k)) for i,k in enumerate(ids))
for p in ['head-bench/old.zip','blind6000/images.zip']:
    files.extend((p,str(k)) for k in range(1500))
ev=np.load('../keeper-within/results.npz')['ev']
x=np.zeros((len(files),3))
for i in sorted(ev):
    p,k=files[i]
    im=Image.open(io.BytesIO(archive(p).read(k))).convert('RGB').resize((224,224),Image.Resampling.BILINEAR).convert('L')
    v=np.asarray(im)/255.
    m=v.reshape(56,4,56,4).mean((1,3))
    bg=np.median(m)
    energy=np.maximum(m-bg,0)**2
    ii=np.pad(energy,((1,0),(1,0))).cumsum(0).cumsum(1)
    mass=ii[14:,14:]-ii[14:,:-14]-ii[:-14,14:]+ii[:-14,:-14]
    x[i]=np.partition(m.ravel(),-8)[-8]-bg,mass.max()/max(energy.sum(),1e-10),np.sqrt(mass.max()/196)
np.savez(sys.stdout.buffer,ev=ev,x=x)
