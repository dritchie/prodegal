"""Blind matched changes to a single keeper input, retaining native files."""
import json, os, random, subprocess
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

root=Path('../../dist/atelier/runs')
out=root/'contexts'
panel=out/'blind'
panel.mkdir(parents=True,exist_ok=True)
positions=list('AB'*32)
random.Random(182263).shuffle(positions)
rows=[]
for i,position in enumerate(positions):
    if (root/'STOP').exists():raise SystemExit(2)
    paths=[root/k/f'{i:02}.png' for k in ('contextBroad','contextFine')]
    a,b=[json.loads(p.with_suffix('.json').read_text()) for p in paths]
    x,y=a['lineage'],b['lineage']
    assert x['scale']=='broad' and y['scale']=='fine'
    assert x['signals'][1]['broad']>.67 and y['signals'][1]['broad']<.23
    assert x['slot']==y['slot'] and x['parents'][0]==y['parents'][0]
    assert a['colorPalette']==b['colorPalette'] and a['seed']==b['seed']
    assert len(a['images'])==len(b['images'])==1
    assert {k:v for k,v in a['images'][0].items() if k!='field'}=={k:v for k,v in b['images'][0].items() if k!='field'}
    assert len(x['slot']['chain'])>=2
    for side in 'AB':
        path=paths[int(side!=position)]
        with Image.open(path) as im:assert im.size==(900,900)
        dest=panel/f'{i:02}-{side}.png'
        if not dest.exists():os.link(path,dest)
        assert os.path.samefile(path,dest)
    with Image.open(paths[0]) as p, Image.open(paths[1]) as q:
        delta=ImageChops.difference(p.convert('RGB'),q.convert('RGB'))
        mean=sum(ImageStat.Stat(delta).mean)/3
    rows.append(dict(broad=position,change=mean,chain=x['slot']['chain'],parents=x['parents']+[y['parents'][1]],
                     group=x['group'],paint=a['images'][0]['treatment']))
for start in range(0,64,16):
    if (root/'STOP').exists():raise SystemExit(2)
    images=[str(panel/f'{i:02}-{side}.png') for i in range(start,start+16) for side in 'AB']
    if (panel/f'{start:02}.jpg').exists():continue
    subprocess.run(['montage',*images,'-tile','8x4','-geometry','194x194+2+2','-background','#181817',str(panel/f'{start:02}.jpg')],check=True)
tmp=out/'pairs.tmp'
tmp.write_text(json.dumps(rows))
tmp.replace(out/'pairs.json')
print('Checked',len(rows),'pairs from',len({r['parents'][0] for r in rows}),'different keeper graphs')
