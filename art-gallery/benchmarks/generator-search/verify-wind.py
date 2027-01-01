"""Validate a replay of v1582 with only one source of the growing curve changed."""
from pathlib import Path
from PIL import Image
import json, os, random, sys

root = Path('../../dist/atelier/runs')
folder = root / 'windReplay'

def read(path):
    return json.loads(path.read_text())

def verify():
    changes = []
    for j in range(3):
        for i in range(64):
            if (root/'STOP').exists():
                raise SystemExit(2)
            a,b = [root/f'best-{v}-{j}'/f'{i:02}.png' for v in [1582,1591]]
            x,y = [read(p.with_suffix('.json')) for p in (a,b)]
            assert y['lineage']['gallery']['revision']==1591
            y['lineage']['gallery']['revision']=1582
            m=y['lineage']
            if x==y:
                assert x==y and a.read_bytes()==b.read_bytes(),(j,i)
                continue
            assert m['experiment']=='whorl' and m['mode']=='short'
            assert x['lineage']['type'] in ['cells','ridged','fbm']
            assert m['type'] in ['waves','gyroid']
            for k in ('parents','signals'):
                assert x['lineage'][k][:2]==m[k][:2]
            for k in ['parents','signals','type','forms','edges']:
                m[k]=x['lineage'][k]
            def neutral(draw):
                f=draw['images'][0]['field']
                keys=[f['a'],f['b']['driver'],f['b']['flow']['field']]
                assert keys[0]==keys[1]==keys[2]
                for key in keys:
                    assert key['op']=='normalize'
                    del key['a']
            neutral(x)
            neutral(y)
            assert x==y and a.read_bytes()!=b.read_bytes(),(j,i)
            with Image.open(b) as im:
                assert im.size==(900,900)
            changes.append((j,i))
    assert changes==[(0,11),(2,36)]
    print('190 identical programs and images. Only the shared field changes in two draws.')
    target=folder/'repair'
    target.mkdir(exist_ok=True)
    rng=random.Random(172352)
    sides=[]
    for n,(page,i) in enumerate(changes,1):
        versions=[1582,1591]
        rng.shuffle(versions)
        for letter,v in zip('AB',versions):
            src=root/f'best-{v}-{page}'/f'{i:02}.png'
            dest=target/f'{n}-{letter}.png'
            if not dest.exists():os.link(src,dest)
            assert dest.samefile(src)
            if v==1591:sides.append(letter)
    return changes,sides

def record(changes,sides):
    review=read(folder/'review91.json')
    assert len(review['choices'])==len(sides)
    assert set(review['novel'])<=set(review['strong'])<={str(i+1)+a for i in range(len(changes)) for a in 'AB'}
    print('Preferred new',sum(a==b for a,b in zip(sides,review['choices'])))
    for page in range(3):
        row=read(root/f'best-1582-{page}/review.json')
        row['source']=f'best-1582-{page}'
        for n,(j,index) in enumerate(changes):
            if j!=page:continue
            for k in ('strong','novel'):
                row[k]=sorted((set(row[k])-{index})|({index} if str(n+1)+sides[n] in review[k] else set()))
        row['maintenanceNotes']=review['notes']
        dest=root/f'best-1591-{page}/review.json'
        temp=dest.with_suffix('.tmp')
        temp.write_text(json.dumps(row,indent=2))
        temp.replace(dest)

if __name__=='__main__':
    changes,sides=verify()
    if sys.argv[1:]==['--record']:record(changes,sides)
