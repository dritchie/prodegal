from keeper_data import graphs,atlas,online,dist
import json
bank=[]
for j,name in enumerate(['grammar_live','grammar_active','grammar_active2','grammar_active3']):
 ids={r['id'] for r in atlas if r['study']==j}
 for r in graphs(online/name,j):
  if r['id'] in ids:bank.append(r['graph'])
assert len(bank)==len(atlas)
p=dist/'atelier/runs/references/forest.json'
p.with_suffix('.tmp').write_text(json.dumps(bank,separators=(',',':')))
p.with_suffix('.tmp').replace(p)
