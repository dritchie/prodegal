"""Fresh audit of candidates frozen before audit images were generated."""
import json,hashlib
from pathlib import Path
import numpy as np
root=Path('art-gallery/dist/generator-search');selection=json.loads((root/'continuation-selection.json').read_text());baseline=json.loads((root/'iterations'/str(selection['baselineAuditIteration'])/'results.json').read_text());a=sorted([r for r in baseline['rows'] if r['split']=='final'],key=lambda r:r['seed']);indices=np.random.default_rng(92019).integers(0,len(a),(10000,len(a)));candidates=[]
for name,digest in selection.get('sourceSHA256',{}).items():assert hashlib.sha256((root/name).read_bytes()).hexdigest()==digest
for selected in selection['candidates']:
 p=root/'iterations'/str(selected['selectedIteration'])/'config.json';assert hashlib.sha256(p.read_bytes()).hexdigest()==selected['configSHA256']
 candidate=json.loads((root/'iterations'/str(selected['auditIteration'])/'results.json').read_text());source_config=json.loads(p.read_text());audit_config=candidate['config'];ignored={'iteration','name','description','evaluationStart','evaluationSplit','librarySize'}
 for key,value in source_config.items():
  if key not in ignored:assert audit_config[key]==value,(key,selected['selectedIteration'])
 b=sorted([r for r in candidate['rows'] if r['split']=='final'],key=lambda r:r['seed']);assert [r['seed'] for r in a]==[r['seed'] for r in b]
 deltas={}
 for k in ['artclip','nodes','objective']:
  d=np.array([y[k]-x[k] for x,y in zip(a,b)]);dist=d[indices].mean(1);deltas[k]={'mean':float(d.mean()),'ci95':[float(x) for x in np.quantile(dist,[.025,.975])]}
 candidates.append({**selected,'summary':candidate['summary']['final'],'librarySize':candidate['config']['librarySize'],'pairedDifferences':deltas,'diversity':candidate.get('diversity',{}).get('final',{})})
records=[json.loads(p.read_text()) for p in (root/'iterations').glob('*/results.json')];continuation=[r for r in records if r['config']['iteration']>=11]
report={'baseline':baseline['summary']['final'],'baselineLibrarySize':baseline['config']['librarySize'],'baselineDiversity':baseline.get('diversity',{}).get('final',{}),'samplesPerGenerator':len(a),'candidates':candidates,'continuationImages':sum(len(r['rows']) for r in continuation),'totalImages':sum(len(r['rows']) for r in records),'continuationPlans':sum(x['candidates'] for r in continuation for x in r['rows']),'intervalMethod':'10,000 paired percentile bootstrap resamples; candidates frozen before the 192 fresh audit seeds; audit labels excluded from fitting and selection.','frozenSelectionVerified':True}
if selection.get('originalAuditIteration') is not None:
 original=json.loads((root/'iterations'/str(selection['originalAuditIteration'])/'results.json').read_text());report['original']={'summary':original['summary']['final'],'diversity':original['diversity']['final'],'librarySize':original['config']['librarySize']}
(root/'continuation-audit.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
