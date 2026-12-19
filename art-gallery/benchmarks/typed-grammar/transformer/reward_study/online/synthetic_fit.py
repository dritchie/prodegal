"""Offline TIPS BT ablation. Only synthetic1275 directories receive new data."""
from synthetic_packets import d
from judge_packets import root,read,test,data
import numpy as np,json,re,shutil
from pathlib import Path
dest=root/'synthetic1275'
dest.mkdir(exist_ok=True)
source=Path('online/feedback')
x=np.load(source/'train.npy')[:2400]
cut=np.load(source/'head-1275.npz')
train=cut['groups']
assert len(train)==373 and train.max()<1920
# Reconstruct test pairs directly from the three held-out ballots.
rows=[r for name in test for r in data(name,'results')]
assert len(rows)==120
pairs=[]
for i,r in enumerate(rows):
 if not r['best']:continue
 b,w=[r['images'].index(r[key]) for key in ('best','worst')]
 j,k=[q for q in range(4) if q not in (b,w)]
 pairs.append(np.array([(b,w),(b,j),(b,k),(j,w),(k,w)])+4*i)
pairs=np.array(pairs)
assert pairs.shape==(96,5,2)
idx=pairs[:,0,0]//4
styles=np.array([r['style'] for r in rows])[idx]
tags=np.array(read(root/'judge1775/data.json')['tags'])
syn=np.load(d/'inputs.npz')
def labels():
 z=np.zeros((3,360,4),int)
 rank=np.zeros((3,360),bool)
 for a in range(3):
  codes=[]
  for start in (0,30,60):
   name=f'syn1275-{a}-{start}.txt'
   f=d/name
   p=f if f.exists() else Path('/tmp')/name
   part=p.read_text().split()
   assert len(part)==120 and all(re.fullmatch('[ABCD]{2}[REX][KN]',q) and q[0]!=q[1] for q in part),name
   if not f.exists():shutil.copyfile(p,f)
   codes.extend(part)
  key=read(d/f'key{a}.json')
  assert sorted(i for i,_ in key)==list(range(360))
  for (i,perm),q in zip(key,codes,strict=True):
   if q[2]!='R':continue
   rank[a,i]=True
   z[a,i,perm['ABCD'.index(q[0])]]=1
   z[a,i,perm['ABCD'.index(q[1])]]=-1
 i,j=np.triu_indices(4,1)
 votes=np.sign(z[:,:,i]-z[:,:,j]).sum(0)
 np.savez(d/'votes.npz',votes=votes,z=z,rank=rank)
 return votes,rank

def differences(x,p):
 a,b=p.reshape(-1,2).T
 return x[a]-x[b]
def fit(z,weights,l2):
 # Accelerated gradient on summed weighted Bradley-Terry NLL plus L2/2 * ||w||².
 gram=z.T@(weights[:,None]*z)
 rate=1/(l2+.25*np.linalg.norm(gram))
 rho=np.sqrt(l2*rate)
 beta=(1-rho)/(1+rho)
 w=prev=np.zeros(z.shape[1])
 for _ in range(10000):
  grad=l2*w-z.T@(weights/(1+np.exp(z@w)))
  if np.linalg.norm(grad)<1e-7:return w
  point=w-rate*grad
  w=point+beta*(point-prev)
  prev=point
 raise ArithmeticError('Did not converge')

def exposure():
 result={}
 for step in [1525,1775]:
  byname={}
  for b in range(3):
   z=np.load(f'online/blind{step}/{step}-{b}.npz')
   for i,t in zip(z['valid'],z['tips']):byname[f'{step}-{b}-{i}']=t
  graphs=read(root/f'trends/{step}/data.json')['rows']
  assert len(graphs)==len(byname)==384
  result[str(step)]=(np.stack([byname[r['name']] for r in graphs]),graphs)
 return result
boot=np.random.default_rng(868).integers(len(idx),size=(20000,len(idx)))
def interval(a):return np.quantile(a[boot].mean(1),[.025,.975]).tolist()
def evaluate(w,pools,ref):
 scores=(x[1920:]@w).reshape(120,4)
 a,b=pairs.transpose(2,0,1)
 m=scores.ravel()[a]-scores.ravel()[b]
 loss=np.logaddexp(0,-m).mean(1)
 hits=(m>0).mean(1)
 if ref is None:ref=(loss,hits,m)
 top=scores[idx].argmax(1)
 human=a[:,0]%4
 ranks=scores[idx].argsort(1).argsort(1)
 known=tags[idx,human]
 exposure={}
 for step,(vectors,graphs) in pools.items():
  order=np.argsort(vectors@w)[::-1][:40]
  selected=[graphs[j] for j in order]
  exposure[step]=dict(mapped=sum(r['tiled'] for r in selected),relief=sum('relief' in r['ops'] for r in selected),
    hyper=sum('map_hyperbolic' in r['ops'] for r in selected),names=[r['name'] for r in selected])
 result=dict(loss=float(loss.mean()),delta=float((loss-ref[0]).mean()),ci=interval(loss-ref[0]),hits=int((m>0).sum()),
  accuracyCI=interval(hits-ref[1]),favorites=int((top==human).sum()),last=int((ranks[np.arange(len(idx)),b[:,0]%4]==0).sum()),
  fixes=int(((m>0)&(ref[2]<=0)).sum()),breaks=int(((m<=0)&(ref[2]>0)).sum()),
  brier=float(np.mean((1/(1+np.exp(m)))**2)),confidence=float((1/(1+np.exp(-np.abs(m)))).mean()),
  style=[float(hits[styles==j].mean()) for j in range(5)],ballot=[float(loss[idx//40==j].mean()) for j in range(3)],
  bias=(tags[idx,top].astype(float)-known).mean(0).tolist(),exposure=exposure,scores=scores.tolist())
 return result,ref
def main():
 votes,rank=labels()
 pools=exposure()
 i,j=np.triu_indices(4,1)
 z=syn['x'][:,i]-syn['x'][:,j]
 human=differences(x,train)
 heads={};results=[];selection={}
 for l2 in [.125,1.]:
  ref=None
  for mode in ['Human','Unanimous','Two or more']:
   threshold={'Human':4,'Unanimous':3,'Two or more':2}[mode]
   # Net vote >= 2 excludes any explicit disagreement.
   use=np.abs(votes)>=threshold
   extra=z[use]*np.sign(votes[use])[:,None]
   selection[mode]=[int(use.any(1).sum()),len(extra)]
   design=np.vstack([human,extra])
   for alpha in ([0] if not len(extra) else [.1,.25,.5,1.]):
    weights=np.r_[np.ones(len(human)),np.full(len(extra),alpha)]
    weights*=len(human)/weights.sum()
    w=fit(design,weights,l2)
    if l2==1 and not alpha:assert np.allclose(w,cut['weight'],atol=1e-6)
    result,ref=evaluate(w,pools,ref)
    heads[f'{l2}-{mode}-{alpha}']=w
    result.update(mode=mode,alpha=alpha,l2=l2)
    results.append(result)
    print(l2,mode,alpha,round(result['loss'],5),result['hits'],result['favorites'],np.round(result['ci'],4),flush=True)
 print(selection,rank.sum(1))
 np.savez(d/'heads.npz',**heads)
 report=dict(results=results,selection=selection,rankings=rank.sum(1).tolist(),styles=np.bincount(syn['style']).tolist(),
    ballots=rows)
 (dest/'data.json').write_text(json.dumps(report,allow_nan=False))
if __name__=='__main__':main()
