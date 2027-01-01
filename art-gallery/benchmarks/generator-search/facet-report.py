"""Check matched native graphs, then counterbalance three variants for review."""
from pathlib import Path
from itertools import permutations
import json, random, os, subprocess
from PIL import Image

root=Path('../../dist/atelier/runs')
out=root/'facets'
blind=out/'blind'
blind.mkdir(parents=True,exist_ok=True)
names=['facetPlain','facetBody','facetLight']
rng=random.Random(89371)
layouts=list(permutations(names))*11
rng.shuffle(layouts)
rows=[]
for i,arrangement in enumerate(layouts[:64]):
    if (root/'STOP').exists():raise SystemExit(2)
    graphs=[json.loads((root/name/f'{i:02}.json').read_text()) for name in names]
    plain,body,light=[g['images'][0] for g in graphs]
    stage=light['pipeline'][0]
    assert plain['colors']==body['colors']==light['colors']
    assert plain['field']==body['field']['a']['a']==stage['field']
    assert body['field']['b']==light['field']==stage['mask']
    assert all(plain[k]==body[k]==stage[k] for k in
               ('light','lightElevation','slopeStrength','ambient','diffuse','specular','shininess'))
    assert len(set(g['lineage']['seed'] for g in graphs))==1
    for letter,name in zip('ABC',arrangement):
        path=root/name/f'{i:02}.png'
        with Image.open(path) as im:assert im.size==(900,900)
        dest=blind/f'{i:02}-{letter}.png'
        if not dest.exists():os.link(path,dest)
        assert os.path.samefile(dest,path)
    info=graphs[1]['lineage']
    rows.append(dict(order=arrangement,shape=info['shape'],parents=info['parents'],sites=info['sites']))
for start in range(0,64,8):
    if (root/'STOP').exists():raise SystemExit(2)
    images=[str(blind/f'{i:02}-{letter}.png') for i in range(start,start+8) for letter in 'ABC']
    dest=blind/f'{start:02}.jpg'
    if not dest.exists():
        tmp=blind/f'{start:02}.partial.jpg'
        subprocess.run(['montage',*images,'-tile','6x4','-geometry','175x175+2+2','-background','#161615',str(tmp)],check=True)
        tmp.replace(dest)
tmp=out/'pairs.tmp'
tmp.write_text(json.dumps(rows))
tmp.replace(out/'pairs.json')
print('Verified 64 matched trios')
