from pathlib import Path
import json,collections,re
root=Path(__file__).resolve().parents[2]/'dist/title-small-speed';d=json.loads((root/'results.json').read_text());c=json.loads((root/'inputs.json').read_text());sources=json.loads((root.parent/'title-text-comparison/inputs.json').read_text())['rows'];by_number={s['number']:s for s in sources}
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
assert d['generation']==c['generation']
for key,m in d['models'].items():
 assert len(m['runs'])==6 and len({r['id'] for r in m['runs']})==6
 assert set(m['sessions'])==({'model'} if key.startswith('smollm2-360') else {'embed_tokens','decoder_model_merged'})
 assert m['eosTokenIds'] and all(isinstance(t,int) for t in m['eosTokenIds'])
 for r in m['runs']:
  if r.get('error'):print(key,r['id'],'FAILED',r['error']);continue
  out=[o for ch in r['chunks'] for o in ch['outputs']];assert len(out)==12
  assert {o['number'] for o in out}=={x['number'] for x in c['rows'][r['group']*12:r['group']*12+12]}
  for ch in r['chunks']:
   assert ch['inputShape'][0]==r['batchSize'] and ch['inputShape'][1]==ch['paddedInputTokens']
   assert len(ch['outputs'])==r['batchSize']
   for o in ch['outputs']:
    assert 0<o['readyMs']<=ch['totalMs'] and 0<o['tokens']<=32
    assert o['reason'] in ['eos','newline','cap'] and '\n' not in o['title']
  assert 0<r['firstTitleMs']<=r['totalMs']
  dup=len(out)-len(set(norm(o['title']) for o in out))
  copies=[o['number'] for o in out if norm(o['title']) in set(map(norm,by_number[o['number']]['titles']))]
  print(key,r['id'],'first',round(r['firstTitleMs']/1000,2),'total',round(r['totalMs']/1000,2),'stop reasons',dict(collections.Counter(o['reason'] for o in out)),'duplicate extras',dup,'original copies',copies)
print('Validated independent batch shapes, captured completion times, output mapping and stopping reasons.')

fixed=json.loads((root/'fixed-results.json').read_text())
assert set(fixed['models'])==set(d['models'])
for key,m in fixed['models'].items():
 assert len(m['runs'])==6
 for r in m['runs']:
  assert not r.get('error')
  outputs=[o for ch in r['chunks'] for o in ch['outputs']]
  assert len(outputs)==12
  assert {o['number'] for o in outputs}=={x['number'] for x in c['rows'][r['group']*12:r['group']*12+12]}
  assert all(o['tokens']==12 and o['reason']=='fixed' for o in outputs)
  assert all(ch['inputShape'][0]==r['batchSize'] for ch in r['chunks'])
print('Validated all fixed-length runs: twelve output tokens per request.')
