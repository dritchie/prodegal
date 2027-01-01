"""Prepare left/right order and confirm that the controls turn only the clusters."""
import json, os, random, subprocess
from pathlib import Path
from PIL import Image
root=Path('../../dist/atelier/runs')
out=root/'placement'
panel=out/'blind'
panel.mkdir(parents=True,exist_ok=True)
positions=list('AB'*32)
random.Random(779273).shuffle(positions)
rows=[]
for i,side in enumerate(positions):
    if (root/'STOP').exists():raise SystemExit(2)
    paths=[root/k/f'{i:02}.png' for k in ('placeAligned','placeTurned')]
    a,b=[json.loads(p.with_suffix('.json').read_text()) for p in paths]
    info=a['lineage']
    assert info['mode']=='aligned' and b['lineage']['mode']=='turned'
    assert info['sites']==b['lineage']['sites']
    assert a['colorPalette']==b['colorPalette']
    n=a['images'][0]['field']['b']
    while n['op']!='flame':n=n['a']
    for t in n['transforms']:
        t['x'],t['y']=-info['side']*t['y'],info['side']*t['x']
    assert a['images']==b['images']
    for k in 'AB':
        p=paths[int(k!=side)]
        with Image.open(p) as im:assert im.size==(900,900)
        target=panel/f'{i:02}-{k}.png'
        if not target.exists():os.link(p,target)
        assert os.path.samefile(p,target)
    rows.append(dict(aligned=side,parents=info['parents'],sites=info['sites'],side=info['side'],
                     style=info['style'],method=info['method'],source=info['forms'][0]))
assert len({x for row in rows for x in row['parents']})==128
for start in range(0,64,16):
    if (root/'STOP').exists():raise SystemExit(2)
    dest=panel/f'{start:02}.jpg'
    if dest.exists():continue
    images=[str(panel/f'{i:02}-{k}.png') for i in range(start,start+16) for k in 'AB']
    temp=dest.with_suffix('.part.jpg')
    subprocess.run(['montage',*images,'-tile','8x4','-geometry','192x192+2+2','-background','#181817',str(temp)],check=True)
    temp.replace(dest)
tmp=out/'pairs.tmp'
tmp.write_text(json.dumps(rows))
tmp.replace(out/'pairs.json')
print('Verified 64 rotations, native sizes, 128 distinct keeper sources and equal palettes')
