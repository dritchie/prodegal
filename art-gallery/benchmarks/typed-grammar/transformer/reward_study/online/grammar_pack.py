"""Prepare the verified native review images at each frozen encoder's input size."""
import json,hashlib,zipfile,io,gzip,os
from pathlib import Path
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
root=Path('grammar_bench')
images=Path('../../../../../dist/graph-training/rloo/keeper-e10/grammar-live')
def pack(args):
    j,items=args
    path=root/f'{j:03}.zip'
    if path.exists():return
    with zipfile.ZipFile(path.with_suffix('.tmp'),'w') as z:
        for i,sha in items:
            raw=(images/f'{i}.webp').read_bytes()
            assert hashlib.sha256(raw).hexdigest()==sha,i
            im=Image.open(io.BytesIO(raw))
            assert im.size==(900,900)
            im=im.convert('RGB')
            for n in (448,224):
                buf=io.BytesIO()
                im.resize((n,n),Image.Resampling.BILINEAR).save(buf,'WEBP',lossless=True,method=1)
                z.writestr(f'{n}/{i}',buf.getvalue())
    path.with_suffix('.tmp').replace(path)
if __name__=='__main__':
    v=json.loads((root/'votes.json').read_bytes())
    m=json.loads(Path('grammar_live/manifest.json').read_bytes())
    assert m['study']==v['study']=='grammar-keepers-v1'
    ids=v['viewed'];yes=set(v['keepers'])
    assert len(set(ids))==len(ids)==len(set(v['hashes']))==12088 and len(yes)==len(v['keepers'])==703 and yes<=set(ids)
    manifest={r['id']:r for r in m['items']}
    assert [manifest[i]['sha'] for i in ids]==v['hashes']
    # Prevent stale shards or head caches from crossing different ballots.
    signature=root/'ballot.sha256'
    digest=hashlib.sha256((root/'votes.json').read_bytes()).hexdigest()
    if signature.exists() and signature.read_text()!=digest:
        raise ValueError('Use a fresh benchmark directory for a changed ballot')
    signature.write_text(digest)
    items=list(zip(ids,v['hashes']))
    with ProcessPoolExecutor(7) as p:
        for j,_ in enumerate(p.map(pack,[(j,items[k:k+256]) for j,k in enumerate(range(0,len(ids),256))])):print(j,flush=True)
