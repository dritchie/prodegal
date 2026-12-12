"""Cross-entropy proposals over active option logits, followed by actual rendering."""
from style_report import study,config
from style_metrics import compare
from prior_minibatch import feedback,render_proposals
from prior_objective import weighted_variety, utility, WEIGHTS, FLOOR
from style import make,evaluate,here
import json,sys,subprocess
import numpy as np

def library():
 script="""import {BASE_ABSTRACTIONS,EDITS} from './art-gallery/dist/generator-search/source/library-v6.mjs';
 console.log(JSON.stringify([...BASE_ABSTRACTIONS,...EDITS].filter(a=>a.kind!=='continuous').map(a=>[a.id,Object.fromEntries(a.options.map(o=>[o.id,o.prior??1/a.options.length]))])))"""
 return dict(json.loads(subprocess.check_output(['node','--input-type=module','-e',script])))

def optimize(base,seed,batch_size=24):
 c=config(base)
 rows=study(base)
 groups=[];columns=[]
 for key,options in library().items():
  if key in ['dynamics','lighting','markScale','sourceScale','warpStrength'] and key not in c['enabledEdits']:continue
  allowed=c['allowedChoices'].get(key,options)
  ids=[o for o in options if o in allowed and not (key=='field' and o=='radial')]
  if len(ids)<2:continue
  counts=np.array([[r['choices'].get(key,r.get('edits',{}).get(key))==o for o in ids] for r in rows])
  if not counts.any():continue
  start=c.get('libraryPriors',{}).get(key,options)
  p=np.array([start[o] for o in ids])
  groups.append((key,start,ids,slice(len(columns),len(columns)+len(ids)),p/p.sum()))
  columns.extend(counts.T)
 x=np.array(columns,dtype=float)
 score=np.array([r['artclip'] for r in rows])
 nodes=np.array([r['nodes'] for r in rows])
 measure=weighted_variety(rows)
 baseline=measure(np.full((1,len(rows)),1/len(rows)))
 rng=np.random.default_rng(seed)
 mu=np.zeros(len(x));sd=np.full(len(x),.22)
 if not 2<=batch_size<=len(rows)//4:raise ValueError("Invalid minibatch size")
 schedule=np.random.default_rng(seed ^ 0x197715).permutation(len(rows))
 def decode(vector):
  return {key:{**start,**{o:start[o]*np.exp(v) for o,v in zip(ids,vector[s])}}
          for key,start,ids,s,p in groups}
 winner=None
 history=[]
 # Approximate proposal ranking only. Pool selection and routing make the
 # likelihood ratio inexact. Never promote without rerendering.
 for step in range(8):
  z=np.clip(rng.normal(mu,sd,(256,len(x))),-.65,.65)
  for _,_,_,s,p in groups:z[:,s]-=np.log(np.exp(z[:,s])@p)[:,None]
  w=np.exp(z@x);w/=w.sum(axis=1,keepdims=True)
  ess=1/(w*w).sum(axis=1)
  retention={k:v/baseline[k] for k,v in measure(w).items()}
  obj=utility(w@score-score.mean(),(w@nodes)/nodes.mean(),retention)-2*(1-ess/len(rows))
  # Keep the inherited distribution available if proposals collapse diversity.
  obj[np.minimum.reduce(list(retention.values()))<FLOOR]=-np.inf
  elite=np.flatnonzero(np.isfinite(obj))
  if not len(elite):
   sd*=.7
   continue
  elite=elite[np.argsort(obj[elite])[-24:]]
  mu=.5*(mu+z[elite].mean(axis=0));sd=np.maximum(.06,.5*(sd+z[elite].std(axis=0)))
  k=elite[-1]
  history.append(dict(proxy=float(obj[k]),effective=float(ess[k]),retention={name:float(v[k]) for name,v in retention.items()}))
  if step%2==1:
   start=(step//2)*batch_size
   control=[rows[j] for j in schedule[start:start+batch_size]]
   seeds=[int(r['seed']) for r in control]
   # Compare separated elite proposals first, then challenge the incumbent.
   other=winner if winner is not None else z[elite[np.argmax(np.linalg.norm(z[elite]-z[k],axis=1))]]
   vectors=[other,z[k]]
   results=feedback(control,render_proposals(c,[decode(v) for v in vectors],seeds))
   delta=results[1]['utility']-results[0]['utility']
   winner=vectors[int(delta>0)].copy()
   # Bound the shift from any one noisy batch.
   strength=.35*min(1.,abs(delta))
   mu=(1-strength)*mu+strength*winner
   history[-1].update(step=step+1,seeds=seeds,measured=results,selected=int(delta>0),
                      influence=strength,selectedLogits=winner.tolist())
   print('Minibatch',step+1,results,flush=True)
 if winner is None:raise ValueError("No measured prior proposal")
 return decode(winner),history

def run(i,base,seed,replica=None,restarts=1,batch_size=24):
 if replica:
  priors,history=config(replica)['libraryPriors'],config(replica)['proposalHistory']
  seed=config(replica)['proposalSeed']
 else:
  proposals=[(s,*optimize(base,s,batch_size)) for s in range(seed,seed+restarts)]
  if restarts>1:
   # Compare actual winners together, never the best proxy of an unrelated proposal.
   rows=study(base)
   sample=np.random.default_rng(seed ^ 0x227).choice(len(rows),batch_size,replace=False)
   control=[rows[j] for j in sample]
   seeds=[int(r['seed']) for r in control]
   results=feedback(control,render_proposals(config(base),[p[1] for p in proposals],seeds))
   index=max(range(restarts),key=lambda j:results[j]['utility'])
   seed,priors,history=proposals[index]
   history.append(dict(restartSeeds=[p[0] for p in proposals],selected=index,
                       measured=results,seeds=seeds))
  else:
   seed,priors,history=proposals[0]
 make(i,base,'Joint library priors · '+str(seed)+(' · replication' if replica else ''),detailBase=base,subsets=[],libraryPriors=priors,optimizePriors=True,varietyWeights=WEIGHTS,proposalSeed=seed,proposalHistory=history)
 evaluate(i)
 candidate,control=study(i),study(base)
 result=compare(candidate,control)
 gain=result['score']-np.mean([r['artclip'] for r in control])
 ratio=result['nodes']/np.mean([r['nodes'] for r in control])
 value=float(utility(gain,ratio,result['retention']))
 print(json.dumps(dict(iteration=i,utility=value,retention=result['retention'],
                       passesFloor=bool(min(result['retention'].values())>=FLOOR))))
 return value if min(result['retention'].values())>=FLOOR else -np.inf
if __name__=='__main__':
 if sys.argv[1:2]!=['--enable']:
  sys.exit('Prior tuning is paused. Use --enable before the iteration number to run it explicitly.')
 run(*map(int,sys.argv[2:]))
