"""Score anonymous independent ratings offline. Never load into reward training."""
from judge_packets import base,root,test,read,data
from pathlib import Path
import numpy as np,json,re,shutil
from compare_heads import kernel_scores
from adaptive import families
out=root/'judge1775'
out.mkdir(exist_ok=True)
rows=[r for n in test for r in data(n,'results')]
assert len(rows)==120
labels=np.array([r['reason'] or 'rank' for r in rows])
rank=labels=='rank'
keep=np.array([bool(r['keep']) for r in rows])
ix=np.flatnonzero(rank)
best,worst=np.array([[r['images'].index(r[k]) for k in ['best','worst']] for r in rows if r['best']]).T
pairs=[]
for b,w in zip(best,worst):
 i,j=sorted(set(range(4))-{b,w})
 pairs.append([(b,w),(b,i),(b,j),(i,w),(j,w)])
a,b=np.array(pairs).transpose(2,0,1)
def margin(s):return s[ix[:,None],a]-s[ix[:,None],b]
def credit(m):return (1+np.sign(m))/2
def rates(s):
 hi=s==s.max(1,keepdims=True);lo=s==s.min(1,keepdims=True)
 return hi/hi.sum(1,keepdims=True),lo/lo.sum(1,keepdims=True)
h=np.load('online/feedback/head-1275.npz')
x=np.load('online/feedback/train.npy')[:2400]
assert h['groups'].max()<1920
tips=(x[1920:]@h['weight']).reshape(-1,4)
assert np.allclose(tips[:40].ravel(),np.load('online/feedback/predictions-1525.npz')['updated'])
weak=kernel_scores(x@x.T,h['groups'],.125)[1920:].reshape(-1,4)
def agent(mode,j):
 key=read(base/f'key{j}.json')
 f=base/f'{mode}{j}.txt'
 if not f.exists():
  tmp=Path(f'/tmp/j1775-{mode}{j}.txt')
  codes=tmp.read_text().split()
  assert len(codes)==120 and all(re.fullmatch('[ABCD]{2}[REX][KN]',q) and q[0]!=q[1] for q in codes)
  shutil.copyfile(tmp,f)
 z=np.zeros((120,4),int);reason=np.empty(120,'U6');k=np.zeros(120,bool)
 for (i,order),q in zip(key,f.read_text().split(),strict=True):
  z[i,order['ABCD'.index(q[0])]]=1
  z[i,order['ABCD'.index(q[1])]]=-1
  reason[i]={'R':'rank','E':'equal','X':'reject'}[q[2]]
  k[i]=q[3]=='K' and q[2]=='R'
 return z,reason,k
def flags():
 alltags=[]
 for n in test:
  d=Path('online')/n
  files=[k for p in read(d/'plan.json') for k in p['files']]
  tags=families(d,files)
  cache={};seq=[]
  for k in files:
   batch,i=k.rsplit('-',1)
   if batch not in cache:cache[batch]=read(d/(batch+'.json'))['ids']
   seq.append(cache[batch][int(i)])
  import subprocess
  codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps(seq).encode()))
  alltags.extend(zip(tags>0,['=relief(' in c for c in codes]))
 return np.array(alltags).reshape(120,4,2)
tags=flags()
styles=np.array([r['style'] for r in rows])
reference=credit(margin(tips))
boot=np.random.default_rng(671).integers(96,size=(10000,96))
def interval(delta):return np.quantile(delta[boot].mean(1),[.025,.975]).tolist()
metrics=[]
def measure(name,s,reasons=None,k=None):
 hi,lo=rates(s)
 correct=credit(margin(s))
 per=correct.mean(1)
 delta=per-reference.mean(1)
 y=dict(name=name,pair=per.mean(),fav=hi[ix,best].mean(),last=lo[ix,worst].mean(),ci=interval(delta),
        fixes=correct[reference==0].sum(),breaks=(1-correct[reference==1]).sum(),
        style=[per[styles[ix]==j].mean() for j in range(5)],
        study=[per[ix//40==j].mean() for j in range(3)],
        bias=((hi[ix,:,None]*tags[ix]).sum(1)-tags[ix,best]).mean(0).tolist(),
        scores=s.tolist())
 if reasons is not None:
  y.update(reasons=reasons.tolist(),keepers=k.tolist(),picked=int(k.sum()),hit=int((k&keep).sum()),
           exactKeep=float((hi[ix,best]*k[ix]*keep[ix]).sum()),
           decisions=[[int(((labels==l)&(reasons==v)).sum()) for v in ['rank','equal','reject']] for l in ['rank','equal','reject']])
 metrics.append(y)
 print(name,*(round(y[m],3) for m in ('pair','fav','last','fixes','breaks')),np.round(y['ci'],3),y.get('decisions'),y.get('picked'),y.get('hit'),y.get('exactKeep'))
 return per
measure('TIPS',tips)
measure('TIPS 0.125',weak)
measure('TIPS best/worst',np.sign(tips-tips.min(1,keepdims=True))+np.sign(tips-tips.max(1,keepdims=True)))
panels=[]
for mode,title in zip('gpeh',['Generic','Guide','Examples · Low','Examples · High']):
 z,r,k=map(np.array,zip(*(agent(mode,j) for j in range(3))))
 for j in range(3):measure(title+' '+str(j+1),z[j],r[j],k[j])
 majority=np.where((r=='equal').sum(0)>=2,'equal',np.where((r=='reject').sum(0)>=2,'reject','rank'))
 panel=z.sum(0)
 per=measure(title,panel,majority,(k.sum(0)>=2)&(majority=='rank'))
 if panels:print('vs generic',interval(per-panels[0]))
 panels.append(per)
 votes=np.stack([np.sign(margin(q)) for q in z])
 for t in (2,3):
  m=votes.sum(0);use=(abs(m)>=t)&(np.all(r[:,ix]=='rank',0)[:,None])
  print('agreement',t,int(use.sum()),(m[use]>0).mean(),reference[use].mean(),int(((m>0)&use&(reference==0)).sum()))
print('styles',np.bincount(styles[ix]))

# Gate on the judges alone before matching the resulting pairs to human labels.
i,j=np.triu_indices(4,1)
truth=np.zeros((120,4))
truth[ix,best]=1
truth[ix,worst]=-1
target=np.sign(truth[:,i]-truth[:,j])
tip=np.sign(tips[:,i]-tips[:,j])
gates={}
for mode in 'gpeh':
 z,r,k=map(np.array,zip(*(agent(mode,jj) for jj in range(3))))
 v=np.sign(z[:,:,i]-z[:,:,j]).sum(0)
 gate=(abs(v)==3)&np.all(r=='rank',0)[:,None]
 known=gate&(target!=0)
 good=(np.sign(v)==target)&known
 bad=known&~good
 print(mode,'total',gate.sum(),'ranked',known.sum(),'unranked set',gate[~rank].sum(),'middle pairs',gate[rank].sum()-known.sum(),'correct',good.sum(),'TIPS correct',((tip==target)&known).sum(),'both correct',(good&(tip==target)).sum(),'both wrong',(bad&(tip!=target)).sum())
 for h in range(3):
  sl=slice(h*40,(h+1)*40)
  print(known[sl].sum(),good[sl].sum(),((tip==target)&known)[sl].sum())
 if mode in 'eh':
  gates[mode]=dict(calls=int(gate.sum()),known=int(known.sum()),correct=int(good.sum()),
                   unranked=int(gate[~rank].sum()),middle=int(gate[rank].sum()-known.sum()),
                   tips=int(((tip==target)&known).sum()))
  if mode=='e':
   lowKnown,lowGood=known,good
  else:
   common=lowKnown&known
   print('common',common.sum(),(lowGood&common).sum(),(good&common).sum())
  mask=known&(tip==np.sign(v))
  print('agree',mask.sum(),(good&mask).sum())
  bootstrap=np.random.default_rng(6).integers(120,size=(10000,120))
  denom=known.sum(1)[bootstrap].sum(1)
  print('ci',np.quantile(good.sum(1)[bootstrap].sum(1)/denom,[.025,.975]))
  print('diff CI',np.quantile((good.astype(int)-((tip==target)&known)).sum(1)[bootstrap].sum(1)/denom,[.025,.975]))

delta=panels[-1]-panels[-2]
effort=dict(ci=interval(delta),gates=gates,better=int((delta>0).sum()),worse=int((delta<0).sum()),same=int((delta==0).sum()))
print('High minus Low',delta.mean(),effort)
(out/'data.json').write_text(json.dumps(dict(metrics=metrics,rows=rows,tags=tags.tolist(),effort=effort),allow_nan=False))
