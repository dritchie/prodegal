"""Evaluate sparse, deterministic substitutions against the same 512 control draws."""
from quality import root,rows,json,sys
from collections import Counter
from functools import lru_cache
import numpy as np
from PIL import Image
from pathlib import Path
ops='deform curl ridge traceFlow relief isocontour hatching stipplePattern contourBands terrace glaze iridescent shade bloom grain chromaticDispersion soften vignette'.split()
@lru_cache(None)
def bank(i):
 p=root/'iterations'/str(i)
 z=np.load(p/'visual-descriptors.npz');gd=json.loads((p/'graph-diversity.json').read_text())
 out={}
 for r,g,e,h,id in zip(rows(i),gd,z['emb'],z['colors'],z['ids'],strict=True):
  assert r['id']==g['id']==id
  c=r['choices'];f=g['features']
  r['nodes']=sum(v for k,v in f.items() if k.startswith('node:'))
  out[r['seed']]=dict(r,run=i,e=e,h=h,g=f,flow='node:traceFlow' in f,style=c.get('marks') or c['appearance'])
 return out
def cohort(*ids):
 a=bank(84).copy()
 for i in ids:a.update(bank(i))
 assert len(a)==512
 return list(a.values())
def effective(c):
 return sum(c.values())**2/sum(x*x for x in c.values())
def metrics(a):
 s=np.array([r['artclip'] for r in a]);n=np.array([r['nodes'] for r in a])
 flow=np.array([r['flow'] for r in a])
 st=Counter(r['style'] for r in a)
 op=Counter(k for r in a for k in ops if 'node:'+k in r['g'])
 keys=sorted(set().union(*(r['g'].keys() for r in a)))
 x=np.array([[r['g'].get(k,0) for k in keys] for r in a],float)
 def dist(z,mode):
  d=np.maximum(0,1-z@z.T)
  if mode!='image':d=np.sqrt(d)
  if mode=='color':return float(d[np.triu_indices(len(d),1)].mean())
  np.fill_diagonal(d,np.inf);return float(np.median(d.min(1)))
 return dict(score=s.mean(),nodes=n.mean(),high=int(sum(s>=60)),flow=int(flow.sum()),top=int(flow[np.argsort(-s)[:50]].sum()),nonflow=s[~flow].mean(),styles=effective(st),ops=effective(op),counts=st,usage=op,color=dist(np.sqrt([r['h'] for r in a]),'color'),image=dist(np.array([r['e'] for r in a]),'image'),graph=dist(np.sqrt(x/x.sum(1,keepdims=True)),'graph'))
def compare(a,b=None):
 if b is None:b=cohort()
 assert len(a)==len(b)==512 and all(x["seed"]==y["seed"] for x,y in zip(a,b))
 m=metrics(a);ref=metrics(b)
 def delta(k):return np.array([r[k]-t[k] for r,t in zip(a,b)])
 m['fixedNonflow']=float(delta('artclip')[[not r['flow'] for r in b]].mean())
 m['net']=m['score']-ref['score']-max(0,2*np.log2(m['nodes']/ref['nodes']))
 m['retention']={k:m[k]/ref[k] for k in ('color','image','graph','ops','styles')}
 return m
def path(r):
 return (Path('/private/tmp/prodegal-search/raw-images/84') if r['run']==84 else root/'iterations'/str(r['run']))/r['image']
def sheet(a):
 im=Image.new('RGB',(800,400))
 for j,r in enumerate(a[:32]):
  im.paste(Image.open(path(r)).resize((100,100)),(j%8*100,j//8*100))
 im.save('/private/tmp/style.jpg',quality=92)
if __name__=='__main__':
 a=cohort(*map(int,sys.argv[1:]));print(json.dumps(compare(a)));sheet([r for r in a if r['run']!=84] or a)
