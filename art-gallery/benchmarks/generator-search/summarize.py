import json,sys,math,statistics,shutil
from pathlib import Path
import numpy as np
from PIL import Image
root=Path('art-gallery/dist/generator-search');n=json.loads((root/'normalization.json').read_text());all_iterations=[]
for p in sorted((root/'iterations').iterdir(),key=lambda p:int(p.name)):
 if not (p/'artclip-scores.json').exists():continue
 if (p/'style-study').exists():continue
 m=json.loads((p/'manifest.json').read_text());config=json.loads((p/'config.json').read_text());scorefile=json.loads((p/'artclip-scores.json').read_text());scores={r['id']:r['score'] for r in scorefile['results']}
 assert len(scores)==len(m['rows'])
 for check in scorefile['validation']['cpu']:assert abs(check['score']-scores[check['id']])<.01
 for r in m['rows']:
  r['artclip']=scores[r['id']];r['scoreZ']=(r['artclip']-n['scoreMean'])/n['scoreSD'];r['nodeZ']=(math.log(r['nodes'])-n['logNodesMean'])/n['logNodesSD'];r['objective']=r['scoreZ']-.5*r['nodeZ']
 summaries={}
 for split in ['search','validation','final']:
  rs=[r for r in m['rows'] if r['split']==split]
  if not rs:continue
  a=np.array([r['artclip'] for r in rs]);nodes=np.array([r['nodes'] for r in rs]);u=np.array([r['objective'] for r in rs]);counts={}
  for r in rs:counts[r['choices']['field']]=counts.get(r['choices']['field'],0)+1
  summaries[split]={'count':len(rs),'meanScore':float(a.mean()),'medianScore':float(np.median(a)),'p10Score':float(np.quantile(a,.1)),'p90Score':float(np.quantile(a,.9)),'meanNodes':float(nodes.mean()),'medianNodes':float(np.median(nodes)),'p90Nodes':float(np.quantile(nodes,.9)),'meanObjective':float(u.mean()),'scoreSE':float(a.std(ddof=1)/len(a)**.5),'objectiveSE':float(u.std(ddof=1)/len(a)**.5),'fieldCounts':counts,'fieldEntropy':float(-sum((c/len(rs))*math.log(c/len(rs)) for c in counts.values())),'uniqueImages':len({r['sha256'] for r in rs})}
 # Publish a predeclared, score-independent subset of search images; retain all raw
 # images in the local audit cache and all numerical records in the report.
 if p.name=='81':eligible={r['seed'] for r in m['rows'] if r['choices']['appearance'] in ('gradient','atmosphere')}
 for index,r in enumerate(m['rows']):
  r['published']=(r['split']=='validation' and (int(p.name)<11 or int(r['id'].split('-')[-1])<24)) or (r['split']!='validation' and int(r['id'].split('-')[-1])<(32 if r['split']=='final' else 12 if int(p.name)>=11 else 16))
  if 81<=int(p.name)<=84 and r['seed'] in eligible:r['published']=True
  if p.name in ('77','78') and int(r['id'].split('-')[-1]) in json.loads((root/'changed-pairs.json').read_text()):r['published']=True
  source=p/r['image'];cache=Path('/private/tmp/prodegal-search/raw-images')/p.name/r['image'];cache.parent.mkdir(parents=True,exist_ok=True)
  if source.exists() and not cache.exists():shutil.copy2(source,cache)
  if not r['published'] and source.exists():source.unlink()
  if r['published']:
   preview=source.with_suffix('.webp')
   if not preview.exists():
    with Image.open(cache) as im:
     im.save(preview,format='WEBP',lossless=True,method=1)
     with Image.open(preview) as decoded:assert np.array_equal(np.array(im.convert('RGBA')),np.array(decoded.convert('RGBA')))
   if source.exists():source.unlink()
   r['scoredImage']=r['image'];r['image']=str(Path(r['image']).with_suffix('.webp'))
 snapshot=json.loads((p/'snapshot.json').read_text());librarySize={'options':sum(len(a['options']) for a in snapshot['abstractions'])+sum(len(a['options']) for a in snapshot['edits']),'families':sum(len(a['options'])>1 or a.get('kind')=='continuous' for a in snapshot['abstractions'])+len(snapshot['edits']),'editFamilies':len(snapshot['edits'])};config['librarySize']=librarySize
 record={'config':config,'summary':summaries,'rows':m['rows'],'visualReview':json.loads((p/'visual-review.json').read_text()) if (p/'visual-review.json').exists() else None,'diversity':json.loads((p/'diversity.json').read_text())['metrics'] if (p/'diversity.json').exists() else {}};(p/'results.json').write_text(json.dumps(record,separators=(',',':')));all_iterations.append(record)
(root/'data.js').write_text('window.GENERATOR_SEARCH='+json.dumps({'normalization':n,'iterations':[{**i,'rows':[{k:v for k,v in r.items() if k!='features'} for r in i['rows']]} for i in all_iterations]}).replace('<','\\u003c')+';\n')
for rec in all_iterations:
 print(rec['config']['iteration'],rec['config']['name'],json.dumps(rec['summary'].get('validation',{})))
