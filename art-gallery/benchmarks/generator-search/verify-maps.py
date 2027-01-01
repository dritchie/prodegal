"""Distinguish an exact maintenance replay from a new draw."""
from pathlib import Path
import json,sys
from PIL import Image

root=Path('../../dist/atelier/runs')
def read(path):
    return json.loads(path.read_text())

def verify():
    changes=[]
    for page in range(3):
        for i in range(64):
            if (root/'STOP').exists():raise SystemExit(2)
            a,b=[root/f'best-{v}-{page}'/f'{i:02}.png' for v in (1506,1507)]
            before,after=[read(x.with_suffix('.json')) for x in (a,b)]
            lineage=after['lineage']
            meta=lineage['gallery']
            assert (meta['revision'],meta['page'],meta['index'])==(1507,page,i)
            meta['revision']=1506
            if after==before:
                assert a.read_bytes()==b.read_bytes()
            else:
                with Image.open(a) as im:assert not any(lo!=hi for lo,hi in im.convert('RGB').getextrema()),a
                changes.append((page,i))
                if (page,i)==(1,63):
                    assert lineage.pop('polygonFit')==[dict(p=6,**{'from':3,'to':4})]
                    s=after['images'][0]['field']['a']['a']['symmetry']
                    assert (s['mode'],s['p'],s['q'])==('hyperbolic',6,4)
                    s['q']=3
                else:
                    assert lineage.pop('postFit')=={'from':'p6m','to':'p3m1'}
                    s=after['pipeline'][0]['symmetry']
                    assert s['group']=='p3m1'
                    s['group']='p6m'
                assert after==before,(page,i)
            with Image.open(b) as im:
                assert im.size==(900,900)
                assert any(lo!=hi for lo,hi in im.convert('RGB').getextrema()),b
    assert changes==[(1,63),(2,33)],changes
    print('190 exact replays, two mapping repairs, no constant images')

def record():
    verdict=read(root/'comparison-1506/maintenance.json')
    for page in range(3):
        if (root/'STOP').exists():raise SystemExit(2)
        source=f'best-1506-{page}'
        row=read(root/source/'review.json')
        row['source']=source
        row['notes']='Initial review of '+source+'. '+row['notes']
        if page:
            i=[None,63,33][page]
            result=verdict[f'{page}/{i}']
            assert result['notes'] and not (result['novel'] and not result['strong'])
            for k in ('strong','novel'):
                assert isinstance(result[k],bool)
                row[k]=sorted((set(row[k])-{i})|({i} if result[k] else set()))
            row['notes']+=f' The remark on {i} refers to the old image. New review of {i}. '+result['notes']
        dest=root/f'best-1507-{page}'/'review.json'
        if dest.exists():assert row==read(dest)
        else:
            temp=dest.with_suffix('.tmp')
            temp.write_text(json.dumps(row,indent=2))
            temp.replace(dest)

if __name__=='__main__':
    verify()
    if sys.argv[1:]==['--record']:record()
