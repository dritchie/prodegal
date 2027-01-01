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
    coarse=np.asarray(im.resize((14,14),Image.Resampling.BOX))/255.
    a=np.asarray(im.resize((56,56),Image.Resampling.BOX))/255.
    dy,dx=np.gradient(a)
    def local(m):return m.reshape(7,8,7,8).mean((1,3))
    xx,yy,xy=local(dx*dx),local(dy*dy),local(dx*dy)
    coherence=np.hypot(xx-yy,2*xy).sum()/(xx+yy).sum().clip(1e-10)
    c=a-a.mean()
    symmetry=np.sum(c*c[::-1,::-1])/max(np.sum(c*c),1e-10)
    x[i]=coarse.std()/max(v.std(),1e-10),coherence,symmetry
np.savez(sys.stdout.buffer,ev=ev,x=x)
