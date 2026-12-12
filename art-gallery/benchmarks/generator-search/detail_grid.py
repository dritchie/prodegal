"""Evaluate pre-rendered disjoint changes, keeping only supported additions."""
from style_report import *
from itertools import product
def search():
 b=study(115)
 out=[]
 for sparse,radial,soft in product([116,117,119,121,123],[None,120,124],[None,118,122]):
  runs=[i for i in [sparse,radial,soft] if i]
  patch={key:r for i in runs for key,r in bank(i).items()}
  assert len(patch)==sum(len(bank(i)) for i in runs)
  a=[patch.get(r['seed'],r) for r in b]
  recipe={k:v for i in runs for k,v in config(i)['detail'].items()}
  m=compare(a,b)
  m['net']-=np.log2(1+len(set(recipe.values()))/128)
  m['eligible']=min(m['retention'].values())>=.97 and m['flow']<=metrics(b)['flow']
  out.append(dict(runs=runs,recipe=recipe,**m))
 # More edits require a paired improvement over the leading single edit.
 def series(m):
  merged={r['seed']:r for i in m['runs'] for r in bank(i).values()}
  return [merged.get(r['seed'],r) for r in b]
 out.sort(key=lambda m:(m['eligible'],m['net']),reverse=True)
 single=next(m for m in out if len(m['runs'])==1 and m['eligible'])
 winner=single
 for m in out:
  if not m['eligible'] or m is single:break
  extra=np.log2((128+len(set(m['recipe'].values())))/129)
  m['overSingle']=[float(v-extra) for v in interval(series(m),series(single))]
  if m['overSingle'][0]>0:
   winner=m;break
 winner['selected']=True
 (root/'detail-grid.json').write_text(json.dumps(out,separators=(',',':')))
 for m in out[:5]+[winner]:print(m['runs'],m['net'],m.get('overSingle'),m.get('selected'))
if __name__=='__main__':search()
