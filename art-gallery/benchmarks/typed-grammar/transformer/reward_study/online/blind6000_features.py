"""Score the reviewed images on Kalachakra without transmitting votes or arm assignments."""
from pathlib import Path
import subprocess,sys,json,io,zipfile
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import numpy as np
d=Path('blind6000')
out=Path('../../../../../dist/graph-training/rloo/keeper-e10/live/blind-direct6000-v2')
items=json.loads((out/'manifest.json').read_text())
code="""import sys,io,zipfile,math
sys.path.insert(0,'packages')
from grammar_patches import tips,sig,mid,torch,F,np,Image
from grammar_dino import DinoDPP
from pathlib import Path
dino=DinoDPP('.')
head=np.load('active3/combo_moe10-0.npz')
src=Path('grammar_pilot.py').read_text()
exec(src[src.index('def predict('):src.index('def collect(')])
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
 for j in range(0,1500,24):
    name=Path('blind6000')/f'features{j}.npz'
    if name.exists():continue
    imgs=[Image.open(io.BytesIO(z.read(str(i)))).convert('RGB') for i in range(j,min(j+24,1500))]
    q,x=score(imgs)
    with open(name.with_suffix('.part'),'wb') as f:np.savez(f,q=q,x=x)
    name.with_suffix('.part').replace(name)
files=[np.load('blind6000/features%d.npz'%j) for j in range(0,1500,24)]
np.savez('blind6000/results.npz',**{k:np.concatenate([f[k] for f in files]) for k in ('q','x')})
"""
def resize(m):
    with Image.open(out/(m['file']+'.webp')) as im:
        b=io.BytesIO()
        im.convert('RGB').resize((384,384),Image.Resampling.BILINEAR).save(b,'WEBP',lossless=True,method=0)
        return b.getvalue()
path=d/'images.zip'
if not path.exists():
    with ThreadPoolExecutor(5) as pool,zipfile.ZipFile(d/'images.tmp','w') as z:
        for i,b in enumerate(pool.map(resize,items)):z.writestr(str(i),b)
    (d/'images.tmp').replace(path)
print('packed',path.stat().st_size)
cmd=[sys.executable,'../../../../title-lora/cuda/remote.py','--host','kalachakra']
prefix='cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088 && source ../../../env.sh && '
with path.open('rb') as f:subprocess.run(cmd+[prefix+'python -c \'exec(bytes.fromhex("'+code.encode().hex()+'"))\''],stdin=f,check=True,timeout=900)
raw=subprocess.check_output(cmd+[prefix+'cat blind6000/results.npz'],timeout=120)
data=np.load(io.BytesIO(raw))
assert data['x'].shape==(1500,768) and data['q'].shape==(1500,)
(d/'results.npz').write_bytes(raw)
print('verified features')
