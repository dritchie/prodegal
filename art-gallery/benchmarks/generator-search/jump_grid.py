"""Recombine disjoint structural substitutions without rendering Cartesian products."""
from style_report import *
from itertools import product

def count(ops):
 if 'unscaled' in ops:ops=ops-{'unscaled','raw','short','long'}
 return 129+len(ops)
def options(i):
 return count({v for k,v in config(i).get('tune',{}).items() if k.startswith('jump-')})

def grid(pairs,base):
 b=study(base)
 groups=[set(bank(i))|set(bank(j)) for i,j in pairs]
 assert len(set.union(*groups))==sum(map(len,groups))
 ref=metrics(b)
 results=[]
 for combo in product(*[(None,*pair) for pair in pairs]):
  ids=[i for i in combo if i]
  patches={k:v for i in ids for k,v in bank(i).items()}
  a=[patches.get(r['seed'],r) for r in b]
  m=compare(a,b)
  ops={v for i in [base,*ids] for k,v in config(i)['tune'].items() if k.startswith('jump-')}
  cost=np.log2(count(ops)/options(base))
  m['net']-=cost
  if base==205 and min(compare(a,study(137))['retention'].values())<.95:continue
  if min(m['retention'].values())<.95 or m['flow']>ref['flow']:continue
  results.append(dict(ids=ids,net=m['net'],mean=m['score'],nodes=m['nodes'],retention=m['retention'],cost=cost))
 results.sort(key=lambda x:x['net'],reverse=True)
 for m in results[:5]:
  patches={k:v for i in m['ids'] for k,v in bank(i).items()}
  a=[patches.get(r['seed'],r) for r in b]
  m['interval']=[v-m['cost'] for v in interval(a,b)]
  print(m['ids'],m['net'],m['interval'],flush=True)
 return results

if __name__=='__main__':
 follow="--follow" in sys.argv
 pairs=[(i,i+1) for i in (range(207,217,2) if follow else range(157,167,2))]
 out=grid(pairs,205 if follow else 155)
 (root/'style-data'/('followup.json' if follow else 'jumps.json')).write_text(json.dumps(out,separators=(',',':')))
