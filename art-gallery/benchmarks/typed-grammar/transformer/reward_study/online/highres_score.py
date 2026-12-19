"""Paired low-effort image presentation pilot, without changing any training inputs."""
from judge_packets import base,root,data,read
import numpy as np,json,re,shutil
from pathlib import Path
folder=Path('online/highres1775')
dest=root/'highres1775'
dest.mkdir(exist_ok=True)
rows=data('blind1775','results')
earlier=read(root/'judge1775/data.json')
assert rows==earlier['rows'][80:120]
letters='ABCD'
def read_agent(j,mode):
 key=read(base/f'key{j}.json')
 if mode=='r':
  f=folder/f'r{j}.txt'
  path=f if f.exists() else Path(f'/tmp/j1775-r{j}.txt')
  codes=path.read_text().split()
  if j==0 and not f.exists() and len(codes)==31:
   codes+=Path('/tmp/j1775-tail.txt').read_text().split()
  assert len(codes)==40 and all(re.fullmatch('[ABCD]{2}[REX][KN]',q) and q[0]!=q[1] for q in codes)
  if not f.exists():f.write_text('\n'.join(codes)+'\n')
  key=[k for k in key if k[0]>=80]
 else:codes=(base/f'e{j}.txt').read_text().split()
 z=np.zeros((40,4),int);reason=np.empty(40,'U6');k=np.zeros(40,bool)
 for (i,order),q in zip(key,codes,strict=True):
  i-=80
  if i<0:continue
  z[i,order[letters.index(q[0])]]=1
  z[i,order[letters.index(q[1])]]=-1
  reason[i]={'R':'rank','E':'equal','X':'reject'}[q[2]]
  k[i]=q[3]=='K' and q[2]=='R'
 assert (abs(z).sum(1)==2).all()
 return z,reason,k
rank=np.array([not r['reason'] for r in rows])
human=np.zeros((40,4))
for i,r in enumerate(rows):
 if rank[i]:
  human[i,r['images'].index(r['best'])]=1
  human[i,r['images'].index(r['worst'])]=-1
assert rank.sum()==34 and not any(r['keep'] for r in rows)
a,b=np.triu_indices(4,1)
def vote(s):return np.sign(s[:,a]-s[:,b])
y=vote(human)
tips=np.array(earlier['metrics'][0]['scores'][80:])
def perf(s):
 pair=(((1+vote(s)*y)/2)*(y!=0)).sum(1)/5
 def hit(sign):
  top=sign*s==(sign*s).max(1,keepdims=True)
  return (top*(human==sign)).sum(1)/top.sum(1)
 return np.stack([pair,hit(1),hit(-1)],axis=1)[rank]
def describe(z):
 return dict(rates=perf(z).mean(0).tolist(),scores=z.tolist())
result=dict(rows=rows,tips=describe(tips))
panels=[];masks=[]
for mode in 'er':
 z,r,k=map(np.array,zip(*(read_agent(j,mode) for j in range(3))))
 s=z.sum(0)
 if mode=='e':assert np.array_equal(s,np.array(earlier['metrics'][14]['scores'])[80:])
 panels.append(perf(s))
 majority=np.where((r=='equal').sum(0)>=2,'equal',np.where((r=='reject').sum(0)>=2,'reject','rank'))
 keep=(k.sum(0)>=2)&(majority=='rank')
 v=np.stack([vote(t) for t in z]).sum(0)
 unanimous=(abs(v)==3)&np.all(r=='rank',0)[:,None]
 known=unanimous&(y!=0)
 masks.append(known)
 result[mode]=dict(**describe(s),individual=[describe(t)['rates'] for t in z],calls=int(unanimous.sum()),
    scored=int(known.sum()),correct=int(((np.sign(v)==y)&known).sum()),tips=int(((vote(tips)==y)&known).sum()),
    reasons=majority.tolist(),keepers=keep.tolist(),ranked=int((rank&(majority=='rank')).sum()),
    tied=sum(t==q['reason']=='equal' for t,q in zip(majority,rows)),reject=sum(t==q['reason']=='reject' for t,q in zip(majority,rows)))
 print(mode,{k:v for k,v in result[mode].items() if k not in ('scores','keepers','reasons')},int(keep.sum()))
delta=panels[1]-panels[0]
boot=np.random.default_rng(1812).integers(34,size=(20000,34))
both=masks[0]&masks[1]
result['comparison']=dict(ci=np.quantile(delta[boot].mean(1),[.025,.975],axis=0).T.tolist(),
 better=int((delta[:,0]>0).sum()),worse=int((delta[:,0]<0).sum()),common=int(both.sum()),
 hits=[int(((vote(np.array(result[m]['scores']))==y)&both).sum()) for m in 'er'])
omit=[i-80 for i,_ in read(base/'key0.json') if i>=80][31:]
subset=~np.isin(np.flatnonzero(rank),omit)
result['comparison'].update(subsets=int(sum(subset)),sensitivity=[float(p[subset,0].mean()) for p in panels])
print(result['comparison'],result['tips']['rates'])
(dest/'data.json').write_text(json.dumps(result,allow_nan=False))
