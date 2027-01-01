"""Check the two geometry repairs against the complete 1527 gallery."""
from pathlib import Path
from PIL import Image
import json,sys

root=Path('../../dist/atelier/runs')
changes={1:52,2:26}
def read(p):
    return json.loads(p.read_text())

def verify():
    for j in range(3):
        for i in range(64):
            if (root/'STOP').exists():raise SystemExit(2)
            a,b=[root/f'best-{v}-{j}'/f'{i:02}.png' for v in [1527,1532]]
            x,y=[read(p.with_suffix('.json')) for p in (a,b)]
            assert y['lineage']['gallery']['revision']==1532
            y['lineage']['gallery']['revision']=1527
            if changes.get(j)!=i:
                assert x==y and a.read_bytes()==b.read_bytes(), (j,i)
                continue
            assert a.read_bytes()!=b.read_bytes()
            assert x['colorPalette']['latents']==y['colorPalette']['latents']
            with Image.open(b) as im:assert im.size==(900,900)
            t=y['lineage']['repairs'].pop()
            if not y['lineage']['repairs']:y['lineage'].pop('repairs')
            if j==1:
                node=y['images'][0]['field']['a']['a']['artwork']['images'][0]
                assert node.pop('normalBoundary')=='frame' and t['op']=='relief'
                assert 0<t['innerSpan']<t['span']*.02
                # Accent partitioning reads the newly corrected field.
                for g in x,y:
                    g['images'][0].pop('colors')
                    g.pop('colorPalette')
                    g['lineage'].pop('hueSplits')
            else:
                node=y['images'][0]['field']['a']
                assert node['op']==t['op']=='branches' and t['visited']<=10
                assert node['maxChildren']==t['to']==2 and t['from']==1
                node['maxChildren']=t['from']
            assert x==y
            print(j,i,t)
    print('190 identical renders and graphs plus two repairs')

def record():
    review=read(root/'flare/gallery32.json')
    assert set(review['novel'])<=set(review['strong'])<={f'{j}/{i}' for j,i in changes.items()}
    for page in range(3):
        row=read(root/f'best-1527-{page}/review.json')
        row['source']=f'best-1527-{page}'
        if page in changes:
            index=changes[page]
            for k in ('strong','novel'):
                row[k]=sorted((set(row[k])-{index})|({index} if f'{page}/{index}' in review[k] else set()))
            row['notes']+=f' Earlier comments on {index} concern the first rendering. '+review['notes']
        dest=root/f'best-1532-{page}/review.json'
        temp=dest.with_suffix('.tmp')
        temp.write_text(json.dumps(row,indent=2))
        temp.replace(dest)
if __name__=='__main__':
    verify()
    if sys.argv[1:]==['--record']:record()
