"""Run via stdin on Endymion from ~/prodegal. Reads only frozen binary shards."""
import numpy as np, json,hashlib
from pathlib import Path
d=Path('data/tokens-v1')
manifest=json.loads((d/'manifest.json').read_text())
result={}
for split in ['train','validation','test']:
 counts=np.zeros(2048,dtype=np.int64)
 for f in manifest['files']:
  if f['split']!=split:continue
  a=np.fromfile(d/(f['stem']+'.bin'),dtype='<u2')
  assert len(a)==f['tokens']
  counts+=np.bincount(a,minlength=2048)
 assert counts[1]==counts[2]==sum(f['rows'] for f in manifest['files'] if f['split']==split)
 result[split]=counts.tolist()
assert sum(map(sum,result.values()))==manifest['all']['tokens']
print(json.dumps(result))
