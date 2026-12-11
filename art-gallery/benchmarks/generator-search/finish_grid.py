"""Search mixtures of field edits using only development renders."""
from style_report import *
from itertools import product
def rule(run,until):
 return dict(op=next(iter(config(run)['finish'].values())),until=until)
def combine(b,soft,relief):
 out=[]
 for r in b:
  seed=r['seed'];u=(((seed^0x7a41e3)*0x6c8e9cf5)&0xffffffff)/2**32
  rules=relief if r['style']=='relief' else soft
  i=next((i for i,t in rules if u<t),None)
  out.append(bank(i).get(seed,r) if i else r)
 return out
def select():
 b=study(97)
 # Retain more than one surface treatment among soft fields.
 soft=[[(102,t),(alt,1)] for t in [.25,.5,.75] for alt in (101,103,106)]+[[(106,1)],[(101,1)]]
 relief=[[]]+[[(i,t)] for i in (105,107,108) for t in (.25,.5,.75,1)]
 relief+=[[(i,.25),(j,.75)] for i,j in [(105,107),(105,108),(107,108)]]
 scores=[]
 for s,l in product(soft,relief):
  m=compare(combine(b,s,l),b)
  plan={'soft':[rule(*r) for r in s],'relief':[rule(*r) for r in l]}
  m['finish']=plan
  m['net']-=np.log2(1+len({v['op'] for rules in plan.values() for v in rules})/124)
  m['eligible']=min(m['retention'].values())>=.97 and m['flow']<=76 and m['usage']['deform']<=179
  m['utility']=m['net']-5*sum(max(0,1-m['retention'][k]) for k in ['styles','ops'])
  scores.append(m)
 scores.sort(key=lambda m:(m['eligible'],m['utility']),reverse=True)
 (root/'finish-grid.json').write_text(json.dumps(scores,separators=(',',':')))
 winner=scores[0];assert winner['eligible']
 make(109,97,'Selected field edits',finish=winner['finish'])
 (root/'iterations/109/style-study').touch()
 print(len(scores),sum(r['eligible'] for r in scores),winner)
if __name__=='__main__':select()
