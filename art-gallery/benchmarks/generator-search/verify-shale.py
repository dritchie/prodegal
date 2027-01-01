"""Audit the free-graph repair against the complete previously reviewed sets."""
from pathlib import Path
from PIL import Image
import json,sys

root=Path('../../dist/atelier/runs')
def read(p):
    return json.loads(p.read_text())

def verify():
    for j in range(3):
        for i in range(64):
            if (root/'STOP').exists():raise SystemExit(2)
            a,b=[root/f'best-{v}-{j}'/f'{i:02}.png' for v in [1520,1521]]
            x,y=[read(p.with_suffix('.json')) for p in (a,b)]
            assert y['lineage']['gallery']['revision']==1521
            y['lineage']['gallery']['revision']=1520
            if (j,i)!=(2,22):
                assert x==y and a.read_bytes()==b.read_bytes()
                continue
            with Image.open(a) as im:assert all(lo==hi for lo,hi in im.convert('RGB').getextrema())
            with Image.open(b) as im:assert max(hi-lo for lo,hi in im.convert('RGB').getextrema())>9
            t=y['lineage']['repairs'].pop()
            node=y['images'][0]['field']['a']['a']
            assert node['op']==t['op']=='terrace' and node['levels']==t['to']>1
            node['levels']=t['from']
            assert node['levels']==1
            # A new height distribution can shift the visible accent.
            assert y['colorPalette']['latents']==x['colorPalette']['latents']
            for g in x,y:
                g['images'][0].pop('colors')
                g.pop('colorPalette')
                g['lineage'].pop('hueSplits')
            assert x==y
            print(t)
    print('191 identical renders and graphs plus one repaired terrace')

def record():
    review=read(root/'fault/gallery.json')
    assert set(review['novel'])<=set(review['strong'])
    for page in range(3):
        row=read(root/f'best-1520-{page}/review.json')
        row['source']=f'best-1520-{page}'
        if page==2:
            for k in ('strong','novel'):
                row[k]=sorted((set(row[k])-{22})|({22} if '2/22' in review[k] else set()))
            row['notes']+=' The comment about 22 refers to the trial. See the replacement review. '+review['notes']
        dest=root/f'best-1521-{page}/review.json'
        temp=dest.with_suffix('.tmp')
        temp.write_text(json.dumps(row,indent=2))
        temp.replace(dest)
if __name__=='__main__':
    verify()
    if sys.argv[1:]==['--record']:record()
