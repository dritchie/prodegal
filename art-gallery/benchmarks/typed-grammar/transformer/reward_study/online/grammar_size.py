"""Rebuild size analysis from local archived surveys. Run from online/."""
from pathlib import Path
import gzip,json
out=Path('../../../../../dist/graph-training/rloo/keeper-e10')
rows=[]
seen=set()
for j,suffix in enumerate(['','', '2','3']):
    d=Path('grammar_active'+suffix if j else 'grammar_live')
    ballot=json.loads((d/'ballot5000.json' if j else Path('grammar_bench/votes.json')).read_bytes())
    m=json.loads((d/'manifest.json').read_bytes())
    ids=ballot['viewed']
    assert len(ids)==(5000 if j else 12088)
    assert set(zip(ids,ballot['hashes']))<={(r['id'],r['sha']) for r in m['items']}
    keep=set(ballot['keepers'])
    assert keep<=set(ids)
    graphs={}
    for path in d.glob('*.gz'):
        with gzip.open(path) as f:
            groups=json.load(f) if j else {'original':map(json.loads,f)}
            for source,group in groups.items():
                for r in group:
                    ops=[n['form'] for n in r['graph']]
                    graphs[r['id']]=(source,len(ops),int(any(k.startswith('hybrid/') for k in ops)))
    for i in ids:
        src,n,h=graphs[i]
        if j:assert src==m['assignment'][str(i)][0]
        assert i not in seen
        seen.add(i)
        rows.append([j,src,n,h,int(i in keep),i])
    print(j,len(keep),flush=True)
(out/'grammar-size.json').write_text(json.dumps(rows,separators=(',',':')))
