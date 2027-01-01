"""Validate a replay of v1580 with only local curve spacing changed."""
from pathlib import Path
from PIL import Image
import json, os, random, sys

root = Path('../../dist/atelier/runs')
folder = root / 'whorlSpace'

def read(path):
    return json.loads(path.read_text())

def verify():
    changes = []
    for j in range(3):
        for i in range(64):
            if (root/'STOP').exists():
                raise SystemExit(2)
            a,b = [root/f'best-{v}-{j}'/f'{i:02}.png' for v in [1580,1582]]
            x,y = [read(p.with_suffix('.json')) for p in (a,b)]
            assert y['lineage']['gallery']['revision']==1582
            y['lineage']['gallery']['revision']=1580
            m=y['lineage']
            if m.get('experiment')!='whorl':
                assert x==y and a.read_bytes()==b.read_bytes(),(j,i)
                continue
            assert m['mode']=='short'
            m['mode']='local'
            prev=x['images'][0]['field']['b']
            after=y['images'][0]['field']['b']
            d=prev['subdivisionSpacing']
            assert after['neighborSpacing']==.39*d
            assert after['guideInfluence']==min(.21*d,prev['guideInfluence'])
            assert after['repulsionRadius']==.85*d
            for k in ['neighborSpacing','guideInfluence','repulsionRadius']:
                after[k]=prev[k]
            assert x==y and a.read_bytes()!=b.read_bytes(),(j,i)
            with Image.open(b) as im:
                assert im.size==(900,900)
            changes.append((j,i))
    assert changes==[(0,11),(1,7),(2,36)]
    print('189 identical programs and images. Only curve spacing changed in three draws.')
    target=folder/'repair'
    target.mkdir(exist_ok=True)
    rng=random.Random(336523)
    sides=[]
    for n,(page,i) in enumerate(changes,1):
        versions=[1580,1582]
        rng.shuffle(versions)
        for letter,v in zip('AB',versions):
            src=root/f'best-{v}-{page}'/f'{i:02}.png'
            dest=target/f'{n}-{letter}.png'
            if not dest.exists():os.link(src,dest)
            assert dest.samefile(src)
            if v==1582:sides.append(letter)
    return changes,sides

def record(changes,sides):
    review=read(folder/'review82.json')
    assert len(review['choices'])==len(sides)
    assert set(review['novel'])<=set(review['strong'])<={str(i+1)+a for i in range(len(changes)) for a in 'AB'}
    print('Preferred new',sum(a==b for a,b in zip(sides,review['choices'])))
    for page in range(3):
        row=read(root/f'best-1580-{page}/review.json')
        row['source']=f'best-1580-{page}'
        for n,(j,index) in enumerate(changes):
            if j!=page:continue
            for k in ('strong','novel'):
                row[k]=sorted((set(row[k])-{index})|({index} if str(n+1)+sides[n] in review[k] else set()))
        row['maintenanceNotes']=review['notes']
        dest=root/f'best-1582-{page}/review.json'
        temp=dest.with_suffix('.tmp')
        temp.write_text(json.dumps(row,indent=2))
        temp.replace(dest)

if __name__=='__main__':
    changes,sides=verify()
    if sys.argv[1:]==['--record']:record(changes,sides)
