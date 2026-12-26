from grammar_split import family
import gzip,json,hashlib,numpy as np
from pathlib import Path
d=Path('grammar_active2')
v=json.loads((d/'ballot5000.json').read_bytes())
m=json.loads((d/'manifest.json').read_bytes())
assert m['study']==v['study']=='grammar-active-v2'
ids=v['viewed']
assert len(set(ids))==len(set(v['hashes']))==5000 and set(v['keepers'])<=set(ids)
assert list(zip(ids,v['hashes']))==[(r['id'],r['sha']) for r in m['items']]
old=np.load('grammar_bench/split.npz')
def key(r):return hashlib.sha256(family(r['graph']).encode()).hexdigest()
a={r['id']:key(r) for path in d.glob('*.gz') for group in json.loads(gzip.decompress(path.read_bytes())).values() for r in group}
b={}
for file in Path('grammar_live').glob('part-*.jsonl.gz'):
    for line in gzip.open(file):
        r=json.loads(line)
        b[r['id']]=key(r)
source=np.array([m['assignment'][str(i)][0] for i in ids])
assert not set(old['ids'])&set(ids)
np.savez(d/'labels.npz',ids=ids,source=source,y=np.isin(ids,v['keepers']).astype(float),fam=[a[i] for i in ids],oldfam=[b[i] for i in old['ids']])
