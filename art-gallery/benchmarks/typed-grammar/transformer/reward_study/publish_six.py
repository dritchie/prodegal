from pathlib import Path
from PIL import Image
import json,sys,hashlib
src=Path(sys.argv[1])
root=Path(__file__).resolve().parents[4]/'dist/graph-training/rloo'
groups=json.loads((src/'six.json').read_text())
out=root/'study06'
out.mkdir(exist_ok=True)
sheet=Image.new('RGB',(1000,1650),'#333')
manifest=[]
seen=set()
for j,g in enumerate(groups):
    names=[]
    for i,r in enumerate(g['rows']):
        f=src/(r['id']+'.webp')
        im=Image.open(f).convert('RGB')
        key=hashlib.sha256(im.tobytes()).hexdigest()[:16]
        assert (key in seen)==(g["split"]=="repeat")
        seen.add(key)
        (out/(key+'.webp')).write_bytes(f.read_bytes())
        names.append('study06/'+key)
        sheet.paste(im.resize((48,48)),(200*(j%5)+48*i,55*(j//5)))
    manifest.append(dict(family=f'six-{j+1}',images=names,prompt=True))
assert len(seen)==540
sheet.save(src/'sheet.jpg',quality=90)
(root/'study-v6.json').write_text(json.dumps(manifest,indent=2))
