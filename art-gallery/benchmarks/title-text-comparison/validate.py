"""Validate genuine run completeness and print descriptive diagnostics (not quality scores)."""
from pathlib import Path
import json,hashlib,re,statistics,collections
root=Path(__file__).resolve().parents[2]/'dist/title-text-comparison'
inputs=json.loads((root/'inputs.json').read_text())
results=json.loads((root/'results.json').read_text())
models=json.loads((root/'models.json').read_text())
by_number={r['number']:r for r in inputs['rows']}
assert len(by_number)==24
assert len({r['choices']['field'] for r in by_number.values()})==18
for r in by_number.values():
 assert len(r['titles'])==16
 assert hashlib.sha256(r['inputPrompt'].encode()).hexdigest()==r['promptSha256']
 assert hashlib.sha256((root.parent/'title-bank'/r['image']).read_bytes()).hexdigest()==r['imageSha256']
assert results['generation']==inputs['generation']
assert set(results['models'])=={'0.6','1.7'}
for size,m in results['models'].items():
 assert m['revision']==models[size]['revision']
 assert {r['number'] for r in m['rows']}==set(by_number)
 assert len(m['rows'])==24
 titles=[]; wrong_counts=[]
 for r in m['rows']:
  assert r['promptSha256']==by_number[r['number']]['promptSha256']
  assert not r['unexpectedThinking']
  assert r['durationMs']>0 and r['tokens']>0
  lines=[re.sub(r'^\s*(?:[-*•]|\d+[.)])\s+','',s.strip()).strip('*"“”') for s in r['raw'].splitlines() if s.strip()]
  titles.extend(lines)
  if len(lines)!=6:wrong_counts.append((r['number'],len(lines)))
 counts=collections.Counter(t.lower() for t in titles)
 print(size, 'titles',len(titles),'median_s',round(statistics.median(r['durationMs'] for r in m['rows'])/1000,2),'range_s',tuple(round(f(r['durationMs'] for r in m['rows'])/1000,2) for f in [min,max]))
 print('Wrong counts:',wrong_counts,'Repeated titles:',[(t,n) for t,n in counts.items() if n>1])
 print('Echo-title count:',sum(bool(re.search(r'\becho(?:es)?\b',t,re.I)) for t in titles))
print('Validated complete paired run, revisions, original titles, prompt hashes and image hashes.')
