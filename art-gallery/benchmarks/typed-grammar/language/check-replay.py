"""Verify exact pilot failures, plus regression hashes for prior gallery renders."""
import hashlib,json
from pathlib import Path
from PIL import Image
cache=Path('cache')
rows=[json.loads(s) for s in (cache/'stage/results.jsonl').read_text().splitlines()]
current={(r['size'],r['id']):r for r in rows}
errors=[r for r in rows if 'error' in r]
print(len(rows),'replayed',len(errors),'errors')
assert not errors
for size in [900,192]:
    expected=set()
    failed=set()
    for line in (cache/f'pilot/result-{size}.jsonl').open():
        row=json.loads(line)
        expected.add(row['id'])
        if 'error' in (row if size==900 else row['g']):
            failed.add(row['id'])
    done={i for n,i in current if n==size}
    print(size,len(done),'original failures now passing',len(done & failed),'of',len(failed))
    assert done==expected
gallery=Path('../../../dist/grammar-review/data')
diff=[]
for item in json.loads((gallery/'report.json').read_text())['items']:
    idx=item['id']
    with Image.open(gallery/f'{idx}.webp') as im:
        if hashlib.sha256(im.convert('RGB').tobytes()).hexdigest()!=current[900,idx]['hash']:
            diff.append(idx)
print('Gallery mismatches',diff)
comp=[r['mae'] for r in rows if 'mae' in r]
print('JS exact',comp.count(0),'of',len(comp),'max MAE',max(comp))
assert not diff
summary=dict(total=len(rows),gallery=300,checks=[{k:r[k] for k in ("id","mae","peak","changed")} for r in rows if "mae" in r])
Path('../../../dist/graph-language/replay.json').write_text(json.dumps(summary))
