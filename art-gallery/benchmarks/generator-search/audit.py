import json,hashlib
from pathlib import Path
import numpy as np
root=Path('art-gallery/dist/generator-search');baseline=json.loads((root/'iterations/9/results.json').read_text());candidate=json.loads((root/'iterations/10/results.json').read_text());a=sorted(baseline['rows'],key=lambda r:r['seed']);b=sorted(candidate['rows'],key=lambda r:r['seed']);assert [r['seed'] for r in a]==[r['seed'] for r in b]
selection=json.loads((root/'selection.json').read_text());selected=root/'iterations'/str(selection['selectedIteration'])/'config.json';assert hashlib.sha256(selected.read_bytes()).hexdigest()==selection['configSHA256']
rng=np.random.default_rng(72019);indices=rng.integers(0,len(a),size=(10000,len(a)));deltas={}
for k in ['artclip','nodes','objective']:
 d=np.array([y[k]-x[k] for x,y in zip(a,b)]);dist=d[indices].mean(axis=1);deltas[k]={'mean':float(d.mean()),'ci95':[float(x) for x in np.quantile(dist,[.025,.975])]}
all_records=[json.loads(p.read_text()) for p in (root/'iterations').glob('*/results.json')]
report={'selectedIteration':selection['selectedIteration'],'samplesPerGenerator':len(a),'baseline':baseline['summary']['final'],'candidate':candidate['summary']['final'],'pairedDifferences':deltas,'intervalMethod':'10,000 paired bootstrap resamples of fresh audit seeds, fixed RNG seed 72019; percentile 95% intervals. These quantify sample uncertainty, not uncertainty about ArtCLIP as a human-aesthetics proxy.','newScoredImages':sum(len(r['rows']) for r in all_records),'initialReusedImages':80,'proposedPlans':sum(x['candidates'] for r in all_records for x in r['rows']),'frozenSelectionVerified':True}
(root/'audit.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
