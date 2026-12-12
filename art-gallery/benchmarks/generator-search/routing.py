"""Search for reusable source-family gates. No seed-specific exceptions."""
from style_report import *
from itertools import product

def route():
 groups=[['terrain','ridged','gabor'],['fracture','flame','growth','julia','branches','reaction'],['fluid','physarum','deposition'],['radial','tiles','shapes']]
 b=study(170);ref=study(137);options=[]
 for mask in product([0,1],repeat=len(groups)):
  fields=[f for bit,g in zip(mask,groups) if bit for f in g]
  if not fields:continue
  a=[r if r['choices']['field'] in fields else s for r,s in zip(study(182),b)]
  m=compare(a,ref)
  # Keep at least 97% of visual variance on development, with margin for transfer.
  eligible=m['retention']['image']>=.97 and min(m['retention'].values())>=.95
  options.append(dict(fields=fields,net=m['net'],eligible=eligible,retention=m['retention']))
 options.sort(key=lambda x:(x['eligible'],x['net']),reverse=True)
 (root/'style-data/routing.json').write_text(json.dumps(options))
 best=options[0]
 assert best['eligible']
 print(best)
 for i,base,run in [(184,170,182),(185,180,183)]:
  fields=best['fields']
  make(i,base,'Source-gated texture difference'+(' · replication' if i==185 else ''),detailBase=base,tune=config(run)['tune'],gates={**config(base)['gates'],'jump-complex':fields},subsets=[[run,fields]])
if __name__=='__main__':route()
