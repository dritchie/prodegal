"""Switch the local gallery only when an entire generator passes review."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[2]/'dist/atelier/runs'
def adoption(revision,pages):
    if (root/'STOP').exists(): raise SystemExit('Studio stopped')
    assert 0<=pages<=64
    names=[f'best-{revision}-{i}' for i in range(pages)] or [str(revision)]
    seen=set()
    for page,name in enumerate(names):
        folder=root/name
        review=json.loads((folder/'review.json').read_text())
        assert review.get('notes') and set(review['novel'])<=set(review['strong'])<=set(range(64))
        for i in range(64):
            if (root/'STOP').exists():raise SystemExit('Studio stopped')
            file=folder/f'{i:02}'
            graph=json.loads(file.with_suffix('.json').read_text())
            meta=graph['lineage']
            assert meta['kind']=='keeper-forest'
            if pages:
                entry=meta['gallery']
                assert (entry['revision'],entry['page'],entry['index'])==(revision,page,i)
            # The routing seed sets the palette. Geometry also depends on
            # the donor graphs, so compare actual renders across batches.
            signature=hashlib.sha256(file.with_suffix('.png').read_bytes()).digest()
            assert signature not in seen, f'Duplicate render at {file}'
            seen.add(signature)
            with Image.open(file.with_suffix('.png')) as im:
                assert im.size==(900,900)
                im.verify()
    manifest={'revision':revision,'batches':names}
    stage=root/'best.tmp'
    stage.write_text(json.dumps(manifest))
    stage.replace(root/'best.json')
    print('Current gallery',revision,len(seen),'unfiltered works')
if __name__=='__main__':adoption(int(sys.argv[1]),int(sys.argv[2]))
