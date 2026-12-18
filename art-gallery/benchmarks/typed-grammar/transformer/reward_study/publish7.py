from pathlib import Path
from PIL import Image
import json,shutil,hashlib
base=Path('models163')
root=Path(__file__).resolve().parents[4]/'dist/graph-training/rloo'
read=lambda f:json.loads(f.read_text())
source=base/'images'
report=root/'tips-selection'
study=root/'study07'
study.mkdir(exist_ok=True)
for k in read(report/'report.json')['images']:
    shutil.copyfile(source/(k+'.webp'),report/(k+'.webp'))
shutil.copyfile('tips-selection.html',report/'index.html')
fresh=report/'fresh'
for k in read(fresh/'report.json')['images']:
    shutil.copyfile(source/(k+'.webp'),fresh/(k+'.webp'))
s=Path('tips-selection.html').read_text().replace('href="../','href="../../').replace('href="fresh/">Exclude previous studies','href="../">Full pool').replace('The 20,000 renders include 940 images from previous studies.', 'These 19,060 renders exclude all 940 previously reviewed images.').replace("d.n===20000","d.n===19060").replace('<h1>TIPS under selection pressure','<h1>Previously unreviewed images')
(fresh/'index.html').write_text(s)
seen=set()
manifest=[]
thumbs=Image.new('RGB',(1000,825),'#333')
for j,g in enumerate(read(base/'seven.json')):
    images=[]
    for i,k in enumerate(g['ids']):
        f=source/(k+'.webp')
        im=Image.open(f).convert('RGB')
        key=hashlib.sha256(im.tobytes()).hexdigest()[:16]
        assert key not in seen
        seen.add(key)
        shutil.copyfile(f,study/(key+'.webp'))
        images.append('study07/'+key)
        thumbs.paste(im.resize((48,48)),(200*(j%5)+48*i,55*(j//5)))
    manifest.append(dict(family=f'seven-{j+1}',images=images,prompt=True,askKeep=g['askKeep']))
assert len(seen)==300 and sum(x['askKeep'] for x in manifest)==25
thumbs.save('/tmp/study07.jpg',quality=90)
(root/'study-v7.json').write_text(json.dumps(manifest,indent=2))
