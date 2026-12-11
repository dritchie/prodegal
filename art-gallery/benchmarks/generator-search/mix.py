from style_metrics import *
from quality import make
from itertools import product
def config(i):return json.loads((root/f'iterations/{i}/config.json').read_text())
def blend(curl,etch,twist,relief,ink):
 assert curl+etch+twist<=1
 groups={'graphic':[(1,ink)],'texture':[(curl,86),(curl+etch,88),(curl+etch+twist,90)],'relief':[(relief,89)]}
 recipe={k:[dict(until=u,policy=config(i)['stylePolicy'],boldInk=i==87) for u,i in v] for k,v in groups.items()}
 out=[]
 for seed,r in bank(84).items():
  u=((seed*0x9e3779b1)&0xffffffff)/2**32
  i=next((i for t,i in groups.get(r['choices']['appearance'],[]) if u<t),84)
  out.append(bank(i).get(seed,r))
 return out,recipe
def search():
 ref=metrics(cohort());results=[]
 for c,e,t,l,j in product([.5,.75,1],[0,.25],[0,.25],[0,.5,1],[85,87]):
  if c+e+t>1:continue
  a,recipe=blend(c,e,t,l,j);m=compare(a)
  # Preserve at least 95% on each axis and penalize any loss of style or operation diversity.
  m['utility']=m['net']-sum(5*max(0,1-m['retention'][k]) for k in ('ops','styles'))
  m['eligible']=min(m['retention'].values())>=.95 and m['flow']<=.15*512 and m['styles']>=ref['styles'] and m['usage']['deform']<=.35*512
  results.append(dict(params=[c,e,t,l,j],**m))
 results.sort(key=lambda m:(m['eligible'],m['utility']),reverse=True)
 (root/'style-grid.json').write_text(json.dumps(results,separators=(',',':')))
 for r in results[:5]: print(r['params'],r['score'],r['utility'],r['eligible'],r['retention'])
 for i,params in [(91,[1,0,0,0,87]),(92,results[0]['params'])]:
  a,recipe=blend(*params)
  make(i,84,'Combined ink and curl' if i==91 else 'Selected mix',samplerVersion=9,mixtures=recipe,params=params,boldInk=params[-1]==87)
if __name__=='__main__':search()
