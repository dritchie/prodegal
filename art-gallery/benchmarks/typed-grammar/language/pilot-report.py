"""Publish only the reviewed sample and summaries. Never select on pixel metrics."""
from pathlib import Path
from collections import Counter,defaultdict
from statistics import mean
import json,base64,gzip
src=Path('cache/pilot')
dest=Path('../../../dist/grammar-review/data')
dest.mkdir(parents=True,exist_ok=True)
def read(p):return json.loads((src/p).read_text())
def save(k,data):(dest/k).write_text(json.dumps(data,separators=(',',':')))
def percent(n,total):return round(100*n/total,2) if total else None
def quant(a):
 b=sorted(a)
 return [b[round((len(b)-1)*x)] for x in [0,.05,.5,.95,1]]
def counter(a):return dict(Counter(a).most_common())
shards=[read(f'{i}.json') for i in range(11)]
rows=[r for s in shards for r in s['rows']]
assert len(rows)==10000 and [r['id'] for r in rows]==list(range(10000))
def summary(a):
 return dict(n=len(a),forms=counter(f for r in a for f in r['forms']),depth=quant([r['depth'] for r in a]),
  sizes=quant([len(r['forms']) for r in a]),shared=percent(sum(bool(r['duplicates']) for r in a),len(a)),
  far=quant([r['far'] for r in a]),sources=counter(k for r in a for k in r['sources']),
  noRamp=percent(sum(not r['sources'] for r in a),len(a)),sharedPolicy=percent(sum(r['shared'] for r in a),len(a)),
  tails=percent(sum(r['tails'] for r in a),sum(r['eligible'] for r in a)),
  tailGraphs=percent(sum(r['tails']>0 for r in a),len(a)),edges=len(set(e for r in a for e in r['edges'])))
def profile(k):
 a=[r[k] for r in rows]
 def present(key):return counter(x for r in a for x in sorted(set(r[key])))
 return dict(size=quant([len(r['ops']) for r in a]),ops=present('ops'),maps=present('modes'),warps=present('warps'),links=present('links'),
  branches=quant([r['branches'] for r in a]),shared=percent(sum(r['reused']>0 for r in a),len(a)),
  distinct=len(set(p for r in a for p in r['pal'])),multi=percent(sum(len(set(r['pal']))>1 for r in a),len(a)))
params=defaultdict(list)
result=dict(ordinary=summary(rows[:9500]),targeted=summary(rows[9500:]),all=summary(rows),
 v1=profile('v1'),v2=profile('v2'),parameters={k:[len(v),*quant(v)] for k,v in params.items()},
 rejects=dict(sum((Counter(s['rejects']) for s in shards),Counter())),oldRetries=sum(s['oldRetries'] for s in shards),
 rates=[summary([r for r in rows if r['rate']==x]) for x in [0,.05,.2]])
def render(a):
 ok=[r for r in a if 'error' not in r]
 return dict(total=len(a),passed=len(ok),fail=counter(r['error'] for r in a if 'error' in r),
  spread=quant([r['spread'] for r in ok]),ms=quant([round(r['seconds']*1000,1) for r in ok]),
  solid=sum(r['spread']==0 for r in ok),subtle=sum(0<r['spread']<2 for r in ok),black=percent(sum(r['black']>.95 for r in ok),len(ok)),
  chroma=quant([r['chroma'] for r in ok]),fps=round(len(ok)/sum(r['seconds'] for r in a),2))
def records(size):
 return [json.loads(l) for l in (src/f'result-{size}.jsonl').open() if l.endswith('\n')]
big=records(900)
items=[]
for r in big:
 if 'error' in r or r['solid']:continue
 img=base64.b64decode(r.pop('image'))
 assert img[:4]==b'RIFF' and img[8:12]==b'WEBP' and img[12:16]==b'VP8L'
 idx=r['id']
 data=read(f'examples/{idx}.json')
 q=rows[idx]
 assert [n['form'] for n in data['graph']]==q['forms']
 (dest/f'{idx}.webp').write_bytes(img)
 save(f'{idx}.json',data)
 items.append(dict(id=idx,seed=q['seed'],forms=q['forms'],target=q.get('target'),sources=q['sources'],tails=q['tails'],rate=q['rate'],depth=q['depth'],spread=r['spread']))
print('gallery',len(items),render(big))
assert len(items)==300 and sum(bool(i['target']) for i in items)==15
result.update(items=items,native=render(big),solid=sum(r.get('solid',False) for r in big))
for r in big:
 if 'error' in r:continue
 assert r['solid']==(r['spread']==0)
if (src/'failures.json').exists():result['js']=read('failures.json')
small=records(192)
assert len(small)==500
def failure_rows(items):
 return [dict(id=r['id'],error=r['error'],seed=rows[r['id']]['seed']) for r in items if 'error' in r]
result['failures']={'native':failure_rows(big)}
for k in ['og','g']:
 a=[r[k] for r in small]
 result[k]=render(a)
 result['failures'][k]=failure_rows(a)
 print(k,result[k])
both=[r for r in small if not any('error' in r[k] for k in ['og','g'])]
result['paired']={k:render([r[k] for r in both]) for k in ['og','g']}
save('report.json',result)
