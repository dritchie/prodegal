"""Record whole-page ratings without disclosing prior votes to the reviewer."""
import sys,json
from pathlib import Path
root=Path('../../dist/atelier/runs')
version,page=sys.argv[1:]
pair=root/('comparison-'+version)/page
v=json.load(sys.stdin)
order=json.loads((pair/'order.json').read_text())
assert v['preference'] in 'AB' and len(v['preference'])==1
def save(p,data):
 tmp=p.with_suffix('.tmp')
 tmp.write_text(json.dumps(data,indent=2))
 tmp.replace(p)
for k,name in order.items():
 row=v[k]
 for stat in ['strong','novel']:
  assert len(set(row[stat]))==len(row[stat])
 assert set(row['novel'])<=set(row['strong'])<=set(range(64))
 assert row['notes']
 print(name,len(row['strong']),len(row['novel']),v['preference']==k)
 dest=root/name/'review.json'
 if dest.exists():assert json.loads(dest.read_text())==row
 else:save(dest,row)
save(pair/'review.json',v)
