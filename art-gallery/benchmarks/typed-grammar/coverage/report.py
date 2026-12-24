"""Combine the editor inventory, exact token counts and probe results."""
from pathlib import Path
import json,collections,hashlib
root=Path('coverage/cache')
def read(p):return json.loads((root/p).read_text())
d=read('masked.json')
s=read('data/tokens-v1/schema.json')
rules=read('data/tokens-v1/rules.json')['rules']
profile=read('runs/graph15-v1/ports.json')['profile']
counts=read('counts.json')
v=read('../../../../dist/graph-tokens/vocab.json')
assert list(s)==[k for k,_ in v['ops']]
assert all(counts['train'][32:212])
assert sum(sum(a) for a in counts.values())==409527140
for f,h in [('grammar.mjs','830e390d2a0c9cfb57c98761b0d914b622e40cf2eebe1dafc635e1ac6dd96545'),('../../dist/graph-tokens/vocab.json','57e2dd5dabdb21de9c0242a3e67c95f5f49a01ce0abf755c346ae99532f6ce83')]:
 assert hashlib.sha256(Path(f).read_bytes()).hexdigest()==h
for a,b in [('quant/quantized.mjs','quantized.mjs'),('tokens/tokenizer.mjs','tokenizer.mjs'),('compact/codec.mjs','codec.mjs')]:
 assert Path(a).read_bytes()==(root/'data/tokens-v1'/b).read_bytes()
assert Path('transformer/constraints.py').read_bytes()==(root/'runs/keeper-res.RrZg28/constraints.py').read_bytes()
paired=read('paired.json')
request=read('request.json')
ops=lambda ix:{v['ops'][t-32][0] for t in request['examples'][ix]['ids'] if 32<=t<212}
for item in paired:item['ops']=sorted(ops(item['index']))
d['paired']=paired
tests=[json.loads(l) for l in (root/'gpu.jsonl').read_text().splitlines()]
gpu=dict(t for t in tests if type(t)==list)
checked=iter(tests[0]['rollout'])
for r in d['probes']:
 if r['stage'] in ('passed','constraint'):r['rollout']=next(checked)
 if r['label'] in gpu:r['gpu']=gpu[r['label']]
assert next(checked,None) is None
d['probeSummary']={}
for label in ['review','random']:
 a=[x for x in d['probes'] if x['label']==label]
 d['probeSummary'][label]=[len(a),sum(x['stage']=='passed' and x['rollout'][0]=='ready' for x in a)]
d['probes']=[r for r in d['probes'] if r['label'] not in ('random','review') or r['stage']!='passed']
def fields(k):
 for i,p in enumerate(profile[k]):
  key=p['key']
  args=rules[k]
  alt=args['types'] if isinstance(args,dict) else {'':args}
  bins={n:a[i] for n,a in alt.items() if a[i]}
  yield dict(key=key,refs=sorted(p['ref']),values=list(p['enum']),length=list(p.get('length',{})),bins=bins,limits=[p['min'],p['max']] if 'min' in p else [],seed=p.get('seed',False))
d['signatures']={k:dict(base=f['base'],fixed=f['fixed'],args=list(fields(k)),counts=[a[j] for a in counts.values()]) for j,(k,f) in enumerate(s.items(),32)}
def variants(op):return [k for k,f in s.items() if f['base'] in (op,'velocity_'+op)]
for e in d['editor']:
 op=e['op']
 e['forms']=variants(op)
 assert e['forms']
 e['missing']=[key for key in e['controls'] if not any(key in s[k]['keys'] for k in e['forms'])]
 optional=set(e['optional'])
 e['combos']=len({tuple(sorted(optional.intersection(s[k]['keys']))) for k in e['forms']})
 assert e['combos']==2**len(optional)
for mode in d['active']:assert variants('cross_'+mode)
print('controls',sum(len(e['controls']) for e in d['editor']),[(e['op'],e['missing']) for e in d['editor'] if e['missing']])
print(d['probeSummary'],len(paired),[t.get('mae',t.get('js')) for t in paired])
print('ports',sum(len(v) for v in profile.values()),'optional',[(e['op'],e['combos']) for e in d['editor'] if e['optional']])
Path('../../dist/graph-coverage/data.json').write_text(json.dumps(d,separators=(',',':')))
assert len(paired)==12 and all(t['js'] is True and isinstance(t['mae'],(int,float)) for t in paired)
assert set().union(*(set(t['ops']) for t in paired))==set(s)
assert d['probeSummary']=={'review':[300,300],'random':[993,992]}
assert sum(isinstance(t.get('gpu'),list) for t in d['probes'])==14
