from pathlib import Path
import json,hashlib,statistics,re,collections
root=Path(__file__).resolve().parents[2]/'dist/title-model-comparison';c=json.loads((root/'inputs.json').read_text());d=json.loads((root/'results.json').read_text());models=json.loads((root/'models.json').read_text());jobs={r['number']:r for r in c['rows']};assert len(jobs)==24
assert d['generation']==c['generation'];assert set(d['models'])==set(models)
previous=json.loads((root.parent/'title-prompt-comparison/results.json').read_text())['models']['1.7']['rows']
for r in previous:assert r['single']['prompt']==jobs[r['number']]['prompt']
for key,m in d['models'].items():
 assert m['revision']==models[key]['revision'] and m['dtype']==models[key]['dtype']
 assert len(m['rows'])==24 and {r['number'] for r in m['rows']}==set(jobs)
 assert set(m['sessions'])==({'model'} if key=='qwen3-1.7' else {'embed_tokens','decoder_model_merged'})
 assert not any('vision' in f for f in m['loadedFiles'])
 titles=[];wrong=[]
 for r in m['rows']:
  assert r['promptSha256']==hashlib.sha256(jobs[r['number']]['prompt'].encode()).hexdigest()
  assert r['totalMs']>=r['generationMs']>0 and r['tokens']>0 and r['inputTokens']>0
  ts=[re.sub(r'^\s*(?:[-*•]|\d+[.)])\s+','',s.strip()).strip('*"“”') for s in r['raw'].splitlines() if s.strip()];titles.extend(ts)
  if len(ts)!=6:wrong.append((r['number'],len(ts)))
 counts=collections.Counter(t.lower() for t in titles)
 print(key,'title lines',len(titles),'wrong counts',wrong,'median total seconds',round(statistics.median(r['totalMs'] for r in m['rows'])/1000,2),'median generation seconds',round(statistics.median(r['generationMs'] for r in m['rows'])/1000,2),'median tokens',statistics.median(r['tokens'] for r in m['rows']))
 print('repeats',[(t,n) for t,n in counts.items() if n>1],'limit hits',[r['number'] for r in m['rows'] if r['tokens']>=256])
 print('sessions',m['sessions'])
print('Validated 72 fresh title batches, identical selected prompts, pinned models, timings and absence of vision sessions/files.')
