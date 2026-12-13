"""Compare zero-shot text prototypes on fixed images, outside frozen report scoring."""
import json,sys
from pathlib import Path
from PIL import Image
from style_encoder import NAMES,PROMPTS,embeddings,prototypes,encode_text,probabilities,np
from style_report import study,root
from style_metrics import path

def alternative():
 old,scale=prototypes()
 extra,_=encode_text({'Atmospheric':[
 'translucent wisps of light suspended in mist against a dark background',
 'an ethereal luminous cloud with delicate filaments fading into atmospheric haze',
 'layers of drifting smoke and light suggesting distance through the air']})
 # Give broad washes and structured haze equal weight. Other classes are unchanged.
 new=np.concatenate([old,old],axis=1)
 new[-1,3:]=extra[0]
 return old,new,scale

def audit(ids,out):
 old,new,scale=alternative()
 for i in ids:
  rows=study(i)
  x=embeddings([path(r) for r in rows])
  a,b=[probabilities(x,t,scale) for t in [old,new]]
  # Compare two atmospheric prototypes. Keep one class probability by
  # selecting the higher atmospheric logit before the five-way softmax.
  dual=np.where((a[:,4]>b[:,4])[:,None],a,b)
  groups=[]
  for r in rows:
   g=json.loads((root/'iterations'/str(r['run'])/r['program']).read_text())['genome']
   ls=g.get('layers',[])
   groups.append('veil' if len(ls)==2 and ls[0]['field']['op']=='flame' and ls[1].get('mask',{}).get('op')=='threshold' else 'relief' if any(l['treatment']=='relief' for l in ls) else 'other')
  for name in ['veil','relief','other']:
   ix=np.flatnonzero(np.array(groups)==name)
   print(i,name,len(ix),*[([int(v) for v in np.bincount(p[ix].argmax(1),minlength=5)],round(p[ix,4].mean(),3)) for p in (a,b,dual)],flush=True)
  np.savez(out/f'prompt-{i}.npz',old=a,new=b,dual=dual,groups=groups)
  changed=np.flatnonzero(a.argmax(1)!=dual.argmax(1))
  im=Image.new('RGB',(600,100*max(1,(len(changed)+5)//6)))
  for k,j in enumerate(changed):
   im.paste(Image.open(path(rows[j])).resize((100,100)),(100*(k%6),100*(k//6)))
  im.save(out/f'changes-{i}.jpg',quality=94)
if __name__=='__main__':audit(map(int,sys.argv[2:]),Path(sys.argv[1]))
