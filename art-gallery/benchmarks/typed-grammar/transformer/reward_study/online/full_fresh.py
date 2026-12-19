"""Render the entire fresh ballot and verify it before publishing the manifest."""
from pathlib import Path
import numpy as np,json,hashlib,shutil
from PIL import Image
from review_pixels import render
from full_features import extract

def finish(d,out,manifest):
    graphs=json.loads((d/'graphs.json').read_text())
    keys=np.load(d/'features.npz')['keys']
    assert list(keys)==[Path(k).name for m in manifest for k in m['images']]
    render([(k,g['graph']) for k,g in zip(keys,graphs,strict=True)],d/'full')
    extract(d,d/'full',keys)
    (out/'detail').mkdir(exist_ok=True)
    for m in manifest:
        m.update(detail=True,detailHashes=[],resolution=900)
        for key in m['images']:
            file=Path(key).name+'.webp'
            src=d/'full'/file
            assert Image.open(src).size==(900,900)
            for dest in [out/file,out/'detail'/file]:
                shutil.copyfile(src,dest)
            m['detailHashes'].append(hashlib.sha256(src.read_bytes()).hexdigest())
    tmp=out/'groups.tmp'
    tmp.write_text(json.dumps(manifest))
    tmp.replace(out/'groups.json')

if __name__=='__main__':
    out=Path('../../../../dist/graph-training/rloo/online-fresh00')
    finish(Path('online/fresh00'),out,json.loads((out/'groups.json').read_text()))
