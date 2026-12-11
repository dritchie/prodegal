"""Fit only search samples. Validation samples are never training observations."""
import json,sys
from pathlib import Path
import numpy as np
root=Path('art-gallery/dist/generator-search');iteration=int(sys.argv[1]);library=int(sys.argv[2]);pairs=bool(int(sys.argv[3]));lam=float(sys.argv[4]) if len(sys.argv)>4 else .5
rows=json.loads((root/'initial-training.json').read_text())
for d in sorted((root/'iterations').iterdir()):
 if not (d/'artclip-scores.json').exists() or int(d.name)>=iteration:continue
 m=json.loads((d/'manifest.json').read_text());scores={x['id']:x['score'] for x in json.loads((d/'artclip-scores.json').read_text())['results']}
 rows.extend({**r,'artclip':scores[r['id']]} for r in m['rows'] if r['split']=='search')
for r in (rows if library>=2 else []):
 for key in ['markScale','warpStrength']:
  if not any(k.startswith('edit:'+key+':') for k in r['features']):r['features']['edit:'+key+':native']=1
 for a,b in [('marks','markScale'),('deformation','warpStrength')]:
  if a in r['choices'] and not any(k.startswith('pair:'+a+'=') and '|'+b+'=' in k for k in r['features']):r['features']['pair:'+a+'='+r['choices'][a]+'|'+b+'=native']=1
norm=json.loads((root/'normalization.json').read_text());keys=sorted({k for r in rows for k in r['features'] if pairs or not k.startswith('pair:')})
keys=[k for k in keys if sum(abs(r['features'].get(k,0))>1e-9 for r in rows)>=3]
x=np.array([[r['features'].get(k,0) for k in keys] for r in rows]);y=np.array([(r['artclip']-norm['scoreMean'])/norm['scoreSD'] for r in rows]);mu=x.mean(0);sd=np.maximum(x.std(0),.2);z=(x-mu)/sd
alpha=20 if pairs else 12
w=np.linalg.solve(z.T@z+alpha*np.eye(len(keys)),z.T@(y-y.mean()))/sd;bias=float(y.mean()-mu@w)
weights={k:float(v) for k,v in zip(keys,w) if abs(v)>1e-8}
names={1:'Learned semantic prior',2:'Composable parameter edits',3:'Interaction-aware prior',4:'Refined balanced prior',5:'Compactness frontier',6:'Quality frontier',7:'Mark and warp edits',8:'Refined expanded library'}
config={'iteration':iteration,'name':names.get(iteration,'Candidate '+str(iteration)),'libraryVersion':library,'preserveRadialMass':iteration>=2,'lambda':lam,'temperature':.7 if iteration<4 else .5,'exploration':.3 if iteration==2 else .2,'pool':32,'predictor':{'intercept':bias,'weights':weights},'training':{'count':len(rows),'includesValidation':False,'ridgeAlpha':alpha,'featureCount':len(weights),'interactions':pairs,'inSampleR2':float(1-np.mean((bias+x@w-y)**2)/np.var(y))},'description':{'1':'Learn a regularized ArtCLIP predictor over existing semantic choices and continuous palette features. Resample 32 cheap plans with a node penalty; retain 20% prior exploration.','2':'Add source frequency, simulation dynamics, and relief-lighting edits. These modify existing nodes. Increase exploration to 30% to measure their effects.','3':'Learn pairwise interactions between source, appearance, material, rewrite, deformation, finish, and source scale.','4':'Refit on accumulated search data and lower sampling temperature.','5':'Explore a stronger node-count penalty using the learned library.','6':'Explore a gentler node-count penalty using the learned library.'}.get(str(iteration),'')}
p=root/'iterations'/str(iteration);p.mkdir(exist_ok=True);(p/'config.json').write_text(json.dumps(config,indent=2));print(json.dumps(config['training']));print('Top positive terms',sorted(weights.items(),key=lambda x:-x[1])[:8]);print('Top negative terms',sorted(weights.items(),key=lambda x:x[1])[:8])
