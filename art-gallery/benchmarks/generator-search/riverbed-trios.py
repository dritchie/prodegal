"""Review the two 900px alternatives next to the unchanged Tension drawing."""
import json,os,random,subprocess,tempfile
from PIL import Image
from pathlib import Path
r=Path('../../dist/atelier/runs')
out=r/'riverbedTrio'
panel=out/'blind'
panel.mkdir(parents=True,exist_ok=True)
def stop():
    if (r/'STOP').exists():raise SystemExit(2)
def read(path):return json.loads(path.read_text())
rng=random.Random(237501)
order=list(range(64))
rng.shuffle(order)
sides=list('AB'*32)
rng.shuffle(sides)
rows=[]
for i,(j,side) in enumerate(zip(order,sides)):
    stop()
    original=read(r/'riverbed'/f'key-{j}.json')
    other=read(r/'riverbedOther'/f'{j:02}.json')['lineage']['control']
    assert other['key']==original['key'] and other['index']!=original['position']
    for k in 'XAB':
        name='riverbed'+('Other' if k=='X' else 'Old' if k==side else 'New')
        source=r/name/f'{j:02}.png'
        with Image.open(source) as im:
            assert im.size==(900,900)
            im.verify()
        target=panel/f'{i:02}-{k}.png'
        if not target.exists():os.link(source,target)
        assert os.path.samefile(source,target)
    rows.append(dict(first=side,position=j))
for start in range(0,64,8):
    stop()
    path=panel/f'{start:02}.jpg'
    if path.exists():continue
    files=[str(panel/f'{j:02}-{k}.png') for j in range(start,start+8) for k in 'XAB']
    with tempfile.TemporaryDirectory(dir=panel) as d:
        tmp=Path(d)/'sheet.jpg'
        subprocess.run(['montage',*files,'-tile','6x4','-geometry','230x230+2+2','-background','#191918',str(tmp)],check=True)
        tmp.rename(path)
p=out/'pairs.json'
if not p.exists():
    with p.with_suffix('.tmp').open('x') as f:json.dump(rows,f)
    p.with_suffix('.tmp').rename(p)
assert read(p)==rows
print('64 blinded trios in separate randomized order')
