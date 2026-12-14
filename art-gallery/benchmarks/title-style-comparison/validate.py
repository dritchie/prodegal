from pathlib import Path
import json,hashlib,re,statistics,collections
root=Path(__file__).resolve().parents[2]/'dist/title-style-comparison'
c=json.loads((root/'inputs.json').read_text());d=json.loads((root/'results.json').read_text());jobs={j['id']:j for j in c['jobs']};source=json.loads((root.parent/'title-text-comparison/inputs.json').read_text())
assert len(jobs)==288 and len(d['responses'])==288
assert {r['id'] for r in d['responses']}==set(jobs)
assert d['generation']==c['generation']
assert d['model']==json.loads((root.parent/'title-text-comparison/models.json').read_text())['1.7']
def clean(s):return s.strip().strip('*"“”')
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
for r in d['responses']:
 j=jobs[r['id']];assert (r['number'],r['arm'],r['trial'])==(j['number'],j['arm'],j['trial'])
 assert r['promptSha256']==hashlib.sha256(j['prompt'].encode()).hexdigest()
 assert not r['unexpectedThinking'] and r['tokens']>0 and r['durationMs']>0
for arm in ['plain','contrasts']:
 rows=[r for r in d['responses'] if r['arm']==arm];duplicates=0;repeated_sets=[];copies=[]
 for source_row in source['rows']:
  ts=[clean(r['raw']) for r in rows if r['number']==source_row['number']];assert len(ts)==6
  counts=collections.Counter(map(norm,ts));extra=sum(n-1 for n in counts.values());duplicates+=extra
  if extra:repeated_sets.append((source_row['number'],extra))
  copies.extend(t for t in ts if norm(t) in set(map(norm,source_row['titles'])))
 print(arm,'median_s',round(statistics.median(r['durationMs'] for r in rows)/1000,2),'within-image duplicate extras',duplicates,'affected sets',repeated_sets,'original copies',copies)
 print('Style-example copies:',[r['id'] for r in rows if norm(clean(r['raw'])) in set(map(norm,c['styleExamples']))],'limit hits:',[r['id'] for r in rows if r['tokens']>=64],'multiline:',[r['id'] for r in rows if len(r['raw'].strip().splitlines())>1])
print('Validated 288 independent requests, exact prompt hashes, model revision and generation settings.')
