"""Continuation fitter: only search rows; cross-validation never sees report validation/audits."""
import json,sys
from pathlib import Path
import numpy as np
ROOT=Path('art-gallery/dist/generator-search')
def enrich(r,mode):
 f={k:v for k,v in r['features'].items() if not k.startswith(('context:','palette-context:','parameter:'))};c=r['choices']
 for key in ['markScale','warpStrength']:
  if not any(k.startswith('edit:'+key+':') for k in f):f['edit:'+key+':native']=1
 if mode>=1:
  for a,b in [('field','tonality'),('field','composition'),('appearance','composition'),('appearance','tonality'),('surface','tonality'),('field','articulation'),('field','marks'),('rewrite','deformation'),('appearance','sourceScale'),('surface','lighting')]:
   av=c.get(a,r.get('edits',{}).get(a,'native'));bv=c.get(b,r.get('edits',{}).get(b,'native'))
   f[f'context:{a}={av}|{b}={bv}']=1
  for category in ['appearance','surface','field']:
   for k,v in list(f.items()):
    if k.startswith('color:') and (category!='field' or any(s in k for s in ['contrast','chroma','neutral'])):f[f'palette-context:{category}={c.get(category,"none")}|{k}']=v
 if mode>=2 and r.get('_genome'):
  values={}
  def walk(n):
   if isinstance(n,list):
    for v in n:walk(v)
   elif isinstance(n,dict):
    op=n.get('op',n.get('treatment'))
    if op:
     for k,v in n.items():
      if isinstance(v,(float,int)) and not isinstance(v,bool) and k not in ['seed','palette','version'] and abs(v)<1e6:
       values.setdefault(f'parameter:{op}:{k}',[]).append(float(np.sign(v)*np.log1p(abs(v))))
    for k,v in n.items():
     if k not in ['generationTrace','lineage']:walk(v)
  walk(r['_genome'])
  for k,vs in values.items():f[k]=float(np.mean(vs))
 return f

def train(iteration,mode,cap=None,cutoff=None):
 rows=json.loads((ROOT/'initial-training.json').read_text())
 for d in sorted((ROOT/'iterations').iterdir(),key=lambda p:int(p.name)):
  if int(d.name)>=(cutoff or iteration) or not (d/'artclip-scores.json').exists():continue
  m=json.loads((d/'manifest.json').read_text());scores={r['id']:r['score'] for r in json.loads((d/'artclip-scores.json').read_text())['results']}
  rows.extend({**r,'artclip':scores[r['id']]} for r in m['rows'] if r['split']=='search' and not any(lo<=r['seed']<lo+192 for lo in [810001,820001,940001]))
 if mode>=2:
  for r in rows:
   if r.get('id','').startswith('i'):
    p=ROOT/'iterations'/r['id'].split('-')[0][1:]/r['program']
    r['_genome']=json.loads(p.read_text())['genome']
 features=[enrich(r,mode) for r in rows];keys=sorted({k for f in features for k in f});keys=[k for k in keys if sum(abs(f.get(k,0))>1e-9 for f in features)>=5]
 x=np.array([[f.get(k,0) for k in keys] for f in features]);norm=json.loads((ROOT/'normalization.json').read_text());y=np.array([(r['artclip']-norm['scoreMean'])/norm['scoreSD'] for r in rows]);folds=np.random.default_rng(3189).permutation(len(y))%4
 def fit(ix,alpha):
  xx=x[ix];yy=y[ix];mu=xx.mean(0);sd=np.maximum(xx.std(0),.2);z=(xx-mu)/sd
  w=np.linalg.solve(z.T@z+alpha*np.eye(len(keys)),z.T@(yy-yy.mean()))/sd
  if cap and cap<len(keys):
   chosen=np.argsort(np.abs(w*sd))[-cap:];zz=z[:,chosen];restricted=np.linalg.solve(zz.T@zz+alpha*np.eye(len(chosen)),zz.T@(yy-yy.mean()))/sd[chosen];w=np.zeros(len(keys));w[chosen]=restricted
  return float(yy.mean()-mu@w),w
 cv=[]
 for alpha in [20,80,240]:
  pred=np.zeros(len(y))
  for fold in range(4):
   bias,w=fit(folds!=fold,alpha);pred[folds==fold]=bias+x[folds==fold]@w
  cv.append({'alpha':alpha,'rmse':float(np.mean((pred-y)**2)**.5),'r2':float(1-np.mean((pred-y)**2)/np.var(y))})
 chosen=min(cv,key=lambda d:d['rmse']);bias,w=fit(np.ones(len(y),dtype=bool),chosen['alpha'])
 return {'intercept':bias,'weights':{k:float(v) for k,v in zip(keys,w) if abs(v)>1e-12}},{'count':len(rows),'trainingIterations':sorted({int(r['id'].split('-')[0][1:]) for r in rows if r.get('id','').startswith('i')}),'includesValidation':False,'ridgeAlpha':chosen['alpha'],'featureCount':int(np.sum(np.abs(w)>1e-12)),'featureCap':cap,'featureSchema':'canonical-v2','crossValidation':cv,'featureMode':mode,'inSampleR2':float(1-np.mean((bias+x@w-y)**2)/np.var(y))}
if __name__=='__main__':
 iteration=int(sys.argv[1]);mode=int(sys.argv[2]);pred,training=train(iteration,mode,int(sys.argv[3]) if len(sys.argv)>3 else None,int(sys.argv[4]) if len(sys.argv)>4 else None)
 config=json.loads((ROOT/'iterations/8/config.json').read_text());config.update(iteration=iteration,name=f'Continuation {iteration}',samplerVersion=2,featureMode=mode,predictor=pred,training=training,evaluationStart=820001,evaluationSplit='validation')
 p=ROOT/'iterations'/str(iteration);p.mkdir(exist_ok=True);(p/'config.json').write_text(json.dumps(config,indent=2));print(json.dumps(training),flush=True)
