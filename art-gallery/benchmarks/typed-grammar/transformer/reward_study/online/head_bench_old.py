from pathlib import Path
import zipfile,json,io,hashlib,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
d=Path('head-bench')
folder=Path('../../../../../dist/graph-training/rloo/keeper-e10/live/blind-direct1750-3620-v2')
items=json.loads((folder/'manifest.json').read_text())
votes=json.loads(Path('keeper_e10_live/direct1750-3620/votes.json').read_text())
assert votes['hashes']==[m['sha'] for m in items] and votes['viewed']==list(range(1500))
def resize(m):
 raw=(folder/(m['file']+'.webp')).read_bytes()
 assert hashlib.sha256(raw).hexdigest()==m['sha']
 im=Image.open(io.BytesIO(raw));assert im.size==(900,900)
 b=io.BytesIO()
 im.convert('RGB').resize((384,384),Image.Resampling.BILINEAR).save(b,'WEBP',lossless=True,method=0)
 return b.getvalue()
p=d/'old.zip'
if not p.exists():
 with ThreadPoolExecutor(5) as pool,zipfile.ZipFile(d/'old.tmp','w') as z:
    for i,b in enumerate(pool.map(resize,items)):z.writestr(str(i),b)
 (d/'old.tmp').replace(p)
with p.open('rb') as f:
 subprocess.run([sys.executable,'../../../../title-lora/cuda/remote.py','--host','kalachakra','cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/head-bench && cat >old.part && mv old.part old.zip'],stdin=f,check=True)
print('complete')
