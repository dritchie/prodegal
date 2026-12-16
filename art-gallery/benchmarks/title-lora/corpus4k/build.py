"""Validate direct authorship files and publish only the separate review corpus."""
from pathlib import Path
import json, hashlib, collections, re, sys
src=Path(__file__).resolve().parent
dist=src.parents[2]/'dist'
out=dist/'title-4k'
original=json.loads((dist/'title-bank/titles.json').read_text())['rows']
rows={r['number']:dict(number=r['number'],titles=r['titles'],image='../title-bank/'+r['image'],seed=r['seed']) for r in original}
images={r['imageSha256'] for r in original}
duplicates=[]
seen={}
def norm(s):
    return re.sub(r'[^a-z0-9]','',s.lower())
for r in original:
    for t in r['titles']:seen[norm(t)]=r['number']
fixes=src/'fixes.json'
fix=json.loads(fixes.read_text()) if fixes.exists() else {}
for f in sorted(src.glob('b?.txt')):
    for line in f.read_text().splitlines():
        if not line.strip():continue
        num,*ts=line.strip().split('|')
        n=int(num)
        assert n not in rows and 1000<n<=4000,n
        assert len(ts)==16,(n,len(ts))
        r=json.loads((src/f'manifests/{n}.json').read_text())
        assert r['number']==n and (out/r['image']).is_file()
        if r['imageSha256'] in images:print('duplicate image',n)
        images.add(r['imageSha256'])
        for i,t in enumerate(ts):
            t=ts[i]=fix.get(f'{n}:{i}',t.strip())
            assert t and len(t.split())<=20,(n,t)
            k=norm(t)
            if k in seen:duplicates.append([n,i,t,seen[k]])
            seen[k]=n
        rows[n]=dict(number=n,titles=ts,image=r['image'],seed=r['seed'])
print('artworks',len(rows),'duplicate additions',len(duplicates))
(src.parent/'work/4k-duplicates.json').write_text(json.dumps(duplicates,indent=1))
(out/'review.json').write_text(json.dumps([rows[n] for n in sorted(rows)]))
if '--final' in sys.argv:
    assert len(rows)==4000 and not duplicates
    bank=src.parent/'work/4k-titles.json'
    bank.write_text(json.dumps(dict(rows=[dict(number=n,titles=r['titles']) for n,r in sorted(rows.items())])))
    split=json.loads((src.parent/'split.json').read_text())
    split['splits']['train'].extend(range(1001,4001))
    split['bank_sha256']=hashlib.sha256(bank.read_bytes()).hexdigest()
    (src/'split.json').write_text(json.dumps(split,indent=2))
