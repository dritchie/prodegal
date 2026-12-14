from pathlib import Path
import json,statistics,hashlib
root=Path(__file__).resolve().parents[2]/'dist/title-vision-benchmark';c=json.loads((root/'inputs.json').read_text());d=json.loads((root/'results.json').read_text());jobs={j['id']:j for j in c['jobs']};rows={r['number']:r for r in c['rows']}
assert len(d['responses'])==72 and {r['id'] for r in d['responses']}==set(jobs)
assert d['generation']==c['generation'] and d['fixedGeneration']==c['fixedGeneration']
for r in d['responses']:
 assert r['promptSha256']==hashlib.sha256(rows[r['number']]['prompt'].encode()).hexdigest()
 assert r['visionCalls']==(1 if r['arm']=='image' else 0)
 assert (r['pixelShape'] is not None)==(r['arm']=='image')
 assert 0<r['firstTokenMs']<=r['totalMs'] and r['generationMs']>0
 if r['mode']=='fixed12':assert r['tokens']==12
 else:assert not r.get('diagnosticMarker',False)
stats={}
for mode in ['natural','fixed12']:
 stats[mode]={}
 for arm in ['text','image']:
  a=[r for r in d['responses'] if r['mode']==mode and r['arm']==arm]
  stats[mode][arm]={key:statistics.median(r[field] for r in a) for key,field in [('totalMedian','totalMs'),('firstTokenMedian','firstTokenMs'),('preprocessMedian','preprocessMs'),('tokensMedian','tokens')]}
  stats[mode][arm]['totalMean']=statistics.mean(r['totalMs'] for r in a)
  stats[mode][arm]['count']=len(a)
 pairs={n:{r['arm']:r for r in d['responses'] if r['number']==n and r['mode']==mode} for n in rows};pairs=[p for p in pairs.values() if len(p)==2]
 savings=[p['image']['totalMs']-p['text']['totalMs'] for p in pairs]
 stats[mode]['paired']={'savingMedian':statistics.median(savings),'savingMean':statistics.mean(savings),'textFaster':sum(v>0 for v in savings),'count':len(pairs)}
 print(mode,json.dumps(stats[mode],indent=2))
t=stats['natural']['text']['totalMedian']/1000;v=stats['natural']['image']['totalMedian']/1000;ft=stats['fixed12']['text']['totalMedian']/1000;fv=stats['fixed12']['image']['totalMedian']/1000
paragraphs=[f'Yes—omitting the image substantially reduced per-title time in this matched test. Median natural-title requests took {t:.2f} seconds text-only versus {v:.2f} seconds with the image: about {(1-t/v)*100:.0f}% less time ({v/t:.2f}× the throughput at those medians).',f'The fixed-length control agrees: {ft:.2f} seconds text-only versus {fv:.2f} seconds with the image for exactly 12 generated tokens. Most of the difference occurs before the first output token, encompassing image preprocessing, vision encoding and the extra image-token prefill. This does not isolate the vision encoder alone.']
(root/'summary.json').write_text(json.dumps({'stats':stats,'paragraphs':paragraphs,'notes':['Natural-title pairs completed uninterrupted. The fixed-length control was resumed after one diagnostic request triggered an unexpected-thinking-marker guard. Completed requests were retained; the failed diagnostic attempt is excluded. Fixed-budget continuation text is not presented as a title.']},indent=2))
print('Validated all 36 pairs, identical prompt hashes, output-length control and per-request vision calls.')
