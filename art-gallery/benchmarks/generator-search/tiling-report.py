"""Check the two complete drawings and shuffle sides independently of visual results."""
import json,math,os,random,subprocess
from pathlib import Path
from PIL import Image

root=Path('../../dist/atelier/runs')
out=root/'tiling'
panel=out/'blind'
panel.mkdir(parents=True,exist_ok=True)
sides=list('AB'*32)
random.Random(774192).shuffle(sides)
rows=[]
for i,side in enumerate(sides):
    if (root/'STOP').exists():raise SystemExit(2)
    paths=[root/k/f'{i:02}.png' for k in ('tileAlong','tileAcross')]
    a,b=[json.loads(p.with_suffix('.json').read_text()) for p in paths]
    info=a['lineage']
    assert info['mode']=='along' and b['lineage']['mode']=='across'
    point=info['point']
    assert point==b['lineage']['point'] and a['colorPalette']==b['colorPalette']
    sa,sb=[g['images'][0]['field']['b']['symmetry'] for g in (a,b)]
    assert abs(sa['angle']-sb['angle']-math.pi/2)<1e-7
    for sym in (sa,sb):
        dx,dy=point['x']-sym['cx'],point['y']-sym['cy']
        y=(dy*math.cos(sym['angle'])-dx*math.sin(sym['angle']))/sym['zoom']
        assert abs(y+(.52 if sym['view']=='halfPlane' else 0))<1e-7
    for k in ('angle','cx','cy'):sa[k]=sb[k]
    assert a['images']==b['images']
    for k in 'AB':
        path=paths[int(k!=side)]
        with Image.open(path) as im:
            assert im.size==(900,900)
            im.verify()
        target=panel/f'{i:02}-{k}.png'
        if not target.exists():os.link(path,target)
        assert os.path.samefile(path,target)
    rows.append(dict(along=side,**{k:info[k] for k in ('point','parents','style','join','material','view')}))
for start in range(0,64,32):
    assert len({x for row in rows[start:start+32] for x in row['parents']})==64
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
print('Verified 64 matched views and all joint landmarks')
