"""Independent read-back and seed-free split check, including duplicate training texts."""
from pathlib import Path
import gzip, json, time, hashlib, collections, re
root=Path('data/quant-adaptive-v1')
base=Path('data/compact-v2')
manifest=json.loads((base/'manifest.json').read_text())
pending={f['file']:f for f in manifest['files']}
seen={}
records=collections.Counter()
duplicates=collections.Counter()
cross=set()
start=time.monotonic()
while pending:
    progress=False
    for p in list(pending):
        done=root/(p+'.verified')
        if not done.exists():
            continue
        progress=True
        split=p.split('/')[0]
        f=pending.pop(p)
        verified=json.loads(done.read_text())
        blob=(root/p).read_bytes()
        assert hashlib.sha256(blob).hexdigest()==verified['sha256']
        lines=gzip.decompress(blob).splitlines()
        assert len(lines)==f['rows']
        with gzip.open(base/p,'rb') as orig:
            for raw,new in zip(orig,lines,strict=True):
                before,text=raw.split(b',"code":',1)
                assert before==new.split(b',"code":',1)[0]
                r=json.loads(new)
                code=r['code']
                indices={int(x) for x in re.findall(r'#(\d+)',code)}
                assert indices==set(range(len(r['seeds'])))
                h=hashlib.sha256(code.encode()).digest()
                records[split]+=1
                if h in seen:
                    if seen[h]!=split:
                        cross.add(h)
                    else:
                        duplicates[split]+=1
                else:
                    seen[h]=split
    if progress: print('Records',sum(records.values()),'remaining shards',len(pending),'overlap',len(cross),flush=True)
    if pending:
        if time.monotonic()-start>7200:raise TimeoutError()
        time.sleep(10)
assert records==manifest['counts']
report=dict(records=records,duplicateRowsWithinSplit=duplicates,uniqueTexts=len(seen),sharedAcrossSplits=len(cross))
print(report,flush=True)
(root/'audit.json').write_text(json.dumps(report,indent=2))
