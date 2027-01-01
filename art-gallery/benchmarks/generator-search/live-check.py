"""Revisit every effectively uniform native image across fifteen batches."""
from pathlib import Path
import json, sys
from PIL import Image

root=Path('../../dist/atelier/runs')
out=root/'live'
manifest=out/'inputs.json'
def spread(file):
    with Image.open(file) as im:
        assert im.size==(900,900)
        return max(b-a for a,b in im.getextrema()[:3])

def save(path,data):
    tmp=path.with_suffix('.part')
    tmp.write_text(json.dumps(data,indent=2))
    tmp.replace(path)

if not manifest.exists():
    ids=[]
    for v in range(1361,1376):
        if (root/'STOP').exists():sys.exit(2)
        for i in range(64):
            draw=f'{v}/{i:02}'
            if spread(root/(draw+'.png'))<=2:ids.append(draw)
    assert len(ids)==15
    save(manifest,ids)
if 'verify' in sys.argv:
    rows=[]
    for draw in json.loads(manifest.read_text()):
        file=out/draw.replace('/','-')
        g=json.loads(file.with_suffix('.json').read_text())
        source=json.loads((root/(draw+'.json')).read_text())
        assert g['colorPalette']==source['colorPalette']
        assert g['lineage']['seed']==source['lineage']['seed']
        rows.append(dict(draw=draw,repairs=g['lineage'].get('repairs',[]),spread=spread(file.with_suffix('.png'))))
    save(out/'results.json',rows)
    print('Varying outputs',sum(r['spread']>2 for r in rows),'of',len(rows))
