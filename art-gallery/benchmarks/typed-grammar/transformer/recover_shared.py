"""Replay only the learned draws previously excluded for shared branches."""
import json, subprocess, sys
from pathlib import Path

for name in sys.argv[1:]:
    base=Path('runs')/('graph15-'+name)
    rows=json.loads((base/'review/review.json').read_text())
    src=(base/'raw/outputs.jsonl').read_text().splitlines()
    assert len(src)==len(rows)
    missing=[i for i,r in enumerate(rows) if r['stage']=='overlap']
    if not missing:continue
    tmp=base/'shared'
    (tmp/'raw').mkdir(parents=True,exist_ok=True)
    (tmp/'raw/outputs.jsonl').write_text(''.join(src[i]+'\n' for i in missing))
    subprocess.run(['node','src/graph15/evaluate.mjs','raw',str(tmp)],check=True)
    subprocess.run([sys.executable,'src/graph15/review.py',str(tmp)],check=True)
    new=json.loads((tmp/'review/review.json').read_text())
    assert len(new)==len(missing)
    for i,r in zip(missing,new):
        assert all(rows[i][k]==r[k] for k in ['id','temp','index','nodes','length'])
        assert r['stage'] in ('rendered','render')
        rows[i]=r
        for ext in ['json','txt','webp']:
            f=tmp/'review'/(r['id']+'.'+ext)
            if f.exists() and not (base/'review'/f.name).exists():
                (base/'review'/f.name).hardlink_to(f)
    review=base/'review/review.json'
    review.rename(base/'review/before-sharing.json')
    review.write_text(json.dumps(rows))
    print(name,len(new),sum(r['stage']=='rendered' for r in new),flush=True)
