"""Prepare paired comparisons from native originals and edgeTrial renders."""
import json, os, random, subprocess
from pathlib import Path
from PIL import Image

root=Path('../../dist/atelier/runs')
out=root/'edgeTrial'
panel=out/'blind'
panel.mkdir(exist_ok=True)
randomness=random.Random(77391)
positions=list('AB'*32)
randomness.shuffle(positions)
rows=[]
for i,position in enumerate(positions):
    if (root/'STOP').exists():raise SystemExit(2)
    draw=out/f'{i:02}.json'
    test=json.loads(draw.read_text())
    source=test['lineage']['matched']
    original=json.loads((root/(source+'.json')).read_text())
    old=original['images'][0]
    new=test['images'][0]
    assert old['colors']==[new['colors'][j] for j in [1,4,2,3,0]]
    assert original['colorPalette']['latents']==test['colorPalette']['latents']
    assert new['field']['op']=='difference' and old['field']['op']=='mix'
    assert new['field']['b']['source']['baseCoverage']==.25
    new['field']['b']['source']['baseCoverage']=0
    assert old['field']['a']==new['field']['a'] and old['field']['b']==new['field']['b']
    for side in 'AB':
        path=draw.with_suffix('.png') if side==position else root/(source+'.png')
        with Image.open(path) as im:assert im.size==(900,900)
        target=panel/f'{i:02}-{side}.png'
        if not target.exists():os.link(path,target)
        assert os.path.samefile(path,target)
    rows.append({'source':source,'test':position})
for start in range(0,64,16):
    images=[str(panel/f'{i:02}-{side}.png') for i in range(start,start+16) for side in 'AB']
    subprocess.run(['montage',*images,'-tile','8x4','-geometry','194x194+2+2','-background','#181817',str(panel/f'{start:02}.jpg')],check=True)
tmp=out/'pairs.tmp'
tmp.write_text(json.dumps(rows))
tmp.replace(out/'pairs.json')
