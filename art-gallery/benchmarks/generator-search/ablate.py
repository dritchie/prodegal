"""Delete warped-copy edits from historical recipes and reuse identical renders."""
from style_report import *
from search_policy import GHOST_EDITS, check_graph, check_recipe
import subprocess
from functools import lru_cache

# Offsets and tone tweaks have no target once their difference stage is deleted.
dependent={'short','long','silver','tint'}
def cleaned(i):
 return {k:v for k,v in config(i)['tune'].items()
         if not (k.startswith('jump-') and v in GHOST_EDITS|dependent)}

@lru_cache(None)
def checked(run,program):
 check_graph(json.loads((root/'iterations'/str(run)/program).read_text())['genome'],program,historical_ablation=True)

def evaluate_history():
 records=[];seen={};proofs=[]
 for i in range(157,224):
  base=155 if config(i)['evaluationStart']==config(155)['evaluationStart'] else 156
  original=study(base)
  policy=cleaned(i)
  check_recipe({'tune':policy})
  changes={k:v for k,v in policy.items() if config(base)['tune'].get(k)!=v}
  key=(base,tuple(changes.items()))
  if key not in seen:
   runs=[210,215] if i==222 else [221,217] if i==223 else [i] if changes else []
   patch={s:r for j in runs for s,r in bank(j).items()}
   assert len(patch)==sum(len(bank(j)) for j in runs)
   a=[patch.get(r['seed'],r) for r in original]
   rows=[]
   for old,r in zip(original,a,strict=True):
    checked(r['run'],r['program'])
    rows.append(dict(base={k:old[k] for k in ['run','program','seed','choices']},target={k:r[k] for k in ['run','program']}))
   if changes:proofs.append(dict(id=i,changes=changes,rows=rows))
   m=compare(a,original);cost=np.log2((130+len(set(changes.values())))/130)
   seen[key]=dict(base=base,edits=changes,score=m['score'],nodes=m['nodes'],high=m['high'],net=m['net']-cost,
                  interval=[x-cost for x in interval(a,original)],retention=m['retention'],runs=runs)
  records.append(dict(iteration=i,**seen[key]))
 subprocess.run(['node',Path(__file__).with_name('ablate.mjs')],input=json.dumps(proofs),text=True,check=True)
 for base in (155,156):
  best=max((m for m in records if m['base']==base),key=lambda x:x['net'])
  print(best,flush=True)
  make(base+69,base,f"Run {best['iteration']} without warped-copy blends",detailBase=base,
       tune=cleaned(best['iteration']),subsets=[[j,[]] for j in best['runs']])
 (dest/'ablation.json').write_text(json.dumps(records,indent=2))
if __name__=='__main__':evaluate_history()
