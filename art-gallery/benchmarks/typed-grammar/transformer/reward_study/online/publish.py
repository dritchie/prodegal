from pathlib import Path
from PIL import Image
import hashlib,json,zipfile
d=Path('online/round0')
root=Path('../../../../dist/graph-training/rloo')
out=root/'online-00'
out.mkdir(exist_ok=True)
m=[]
sheet=Image.new('RGB',(1000,680),'#292929')
seen=set()
with zipfile.ZipFile(d/'input.zip','w') as z:
    for j,g in enumerate(json.loads((d/'plan.json').read_text())):
        images=[]
        for i,k in enumerate(g['images']):
            f=d/(k+'.webp')
            im=Image.open(f).convert('RGB')
            digest=hashlib.sha256(im.tobytes()).hexdigest()[:20]
            assert digest not in seen
            seen.add(digest)
            (out/(digest+'.webp')).write_bytes(f.read_bytes())
            images.append('online-00/'+digest)
            z.write(f,str(j*4+i))
            sheet.paste(im.resize((59,59)),(j%4*250+60*i,j//4*68))
        m.append(dict(family='r00-'+str(j+1),images=images,prompt=False,askKeep=True))
assert len(seen)==160
sheet.save(d/'sheet.jpg',quality=92)
(out/'groups.json').write_text(json.dumps(m))
