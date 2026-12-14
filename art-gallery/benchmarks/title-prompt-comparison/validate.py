from pathlib import Path
import json,statistics,re,collections
root=Path(__file__).resolve().parents[2]/'dist/title-prompt-comparison'
c=json.loads((root/'inputs.json').read_text());d=json.loads((root/'results.json').read_text());models=json.loads((root.parent/'title-text-comparison/models.json').read_text())
assert d['generation']==c['generation'] and d['themeGeneration']==c['themeGeneration']
by_number={r['number']:r for r in c['rows']};assert len(by_number)==24
assert set(d['models'])=={'0.6','1.7'}
for size,m in d['models'].items():
 assert len(m['rows'])==24 and {r['number'] for r in m['rows']}==set(by_number)
 assert m['revision']==models[size]['revision']
 for r in m['rows']:
  examples='\n'.join('- '+t for t in by_number[r['number']]['titles'])
  assert r['single']['prompt']==c['singleTemplate'].replace('{examples}',examples)
  assert r['theme']['prompt']==c['themeTemplate'].replace('{examples}',examples)
  assert r['two']['prompt']==c['twoTemplate'].replace('{theme}',r['theme']['raw'].strip()).replace('{examples}',examples)
  for a in ['single','theme','two']:
   assert not r[a]['unexpectedThinking'] and r[a]['durationMs']>0 and r[a]['tokens']>0
 for a in ['single','two']:
  counts=[];titles=[]
  for r in m['rows']:
   ts=[re.sub(r'^\s*(?:[-*•]|\d+[.)])\s+','',s.strip()).strip('*"“”') for s in r[a]['raw'].splitlines() if s.strip()];titles.extend(ts)
   if len(ts)!=6:counts.append((r['number'],len(ts)))
  repetitions=collections.Counter(t.lower() for t in titles)
  print(size,a,'title lines',len(titles),'wrong counts',counts,'repeats',[(t,n) for t,n in repetitions.items() if n>1])
  print('Median title generation seconds:',round(statistics.median(r[a]['durationMs'] for r in m['rows'])/1000,2),'echo lines:',sum(bool(re.search(r'\becho(?:es)?\b',t,re.I)) for t in titles),'token-limit hits:',[r['number'] for r in m['rows'] if r[a]['tokens']>=256])
 print('Median two-step total seconds:',round(statistics.median(r['theme']['durationMs']+r['two']['durationMs'] for r in m['rows'])/1000,2))
 print('Theme limit hits:',[r['number'] for r in m['rows'] if r['theme']['tokens']>=128])
print('Validated all 96 new title batches, 48 theme descriptions, exact prompts, model revisions and settings.')
