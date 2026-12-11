"""Paired cost-benefit analysis. Run after summarizing the scored batches."""
from quality import root,rows
import math,json,numpy as np,sys
def measure(i,base,split):
 def load(j):
  p=root/'iterations'/str(j)
  d=json.loads((p/'diversity.json').read_text())['metrics'][split]
  s=json.loads((p/'snapshot.json').read_text())
  a=sorted(rows(j,split),key=lambda r:r['seed'])
  return a,sum(len(x['options']) for x in s['abstractions']+s['edits']),np.array([d['color']['meanPairwise'],d['appearance']['medianNearestNeighbor'],d['graph']['medianNearestNeighbor']])
 a,l,v=load(i);b,m,u=load(base)
 assert [r['seed'] for r in a]==[r['seed'] for r in b]
 x,y=[np.array([[r['artclip'],r['nodes']] for r in rs]) for rs in [a,b]]
 def calc(x,y):
  score,n=x.mean(axis=-2).T;ref,k=y.mean(axis=-2).T
  cost=2*np.maximum(0,np.log2(n/k))+max(0,math.log2(l/m))
  return score-ref,cost
 gain,cost=calc(x,y)
 ix=np.random.default_rng(8712).integers(len(a),size=(10000,len(a)))
 g,c=calc(x[ix],y[ix])
 return dict(iteration=i,baseline=base,score=x[:,0].mean(),nodes=x[:,1].mean(),options=l,over60=float(np.mean(x[:,0]>=60)),baseline60=float(np.mean(y[:,0]>=60)),gain=gain,cost=cost,net=gain-cost,half=gain-cost/2,double=gain-2*cost,interval=np.quantile(g-c,[.025,.975]).tolist(),retention=(v/u).tolist(),passes=bool(min(v/u)>=.95 and gain>cost))
if __name__=='__main__':
 out=[]
 for arg in sys.argv[1:]:
  i,b=map(int,arg.split('/'));d=measure(i,b,'validation' if b in (31,64,81) else 'final');out.append(d)
  print(i,*[round(d[k],2) for k in ['score','nodes','options','gain','cost','net','double']],np.round(d['retention'],3),d['passes'])
 (root/'tradeoff.json').write_text(json.dumps(out,indent=2))
