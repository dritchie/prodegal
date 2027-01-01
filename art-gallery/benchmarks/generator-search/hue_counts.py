"""Count visible hue ranges using an evenly spaced sample of original pixels."""
import json,sys
from pathlib import Path
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[2]/'dist/atelier/runs'
out=root/'hues'
out.mkdir(exist_ok=True)
rgb=np.arange(256)/255
lut=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
def hues(pixels):
 r,g,b=lut[pixels].T
 x=np.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
 y=np.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
 z=np.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
 a=1.9779984951*x-2.428592205*y+.4505937099*z
 b=.0259040371*x+.7827717662*y-.808675766*z
 sel=a*a+b*b>=.055**2
 h=np.arctan2(b[sel],a[sel])
 hist=np.bincount(np.floor(np.degrees(h)%360).astype(int)%360,minlength=360)
 # 30 degree arcs, starting every five degrees. Require actual mean
 # hues at least 70 degrees apart so close tones can't count twice.
 c=hist*np.exp(1j*np.deg2rad(np.arange(360)+.5))
 ix=(np.arange(0,360,5)[:,None]+np.arange(30))%360
 mass=hist[ix].sum(1)/len(pixels)
 means=np.rad2deg(np.angle(c[ix].sum(1)))
 dist=np.abs((means[:,None]-means+180)%360-180)
 share=np.minimum(mass[:,None],mass)
 share[dist<70]=0
 return round(float(share.max()),5),round(float(sel.mean()),5)
def stats(run):
 if run=='keepers':
  atlas=root.parents[1]/'graph-training/rloo/keeper-e10/keeper-atlas'
  files=[atlas/(r['sha']+'.webp') for r in json.load(open(atlas/'data.json'))]
 else:files=[root/run/f'{i:02}.png' for i in range(64)]
 result=[]
 for path in files:
  with Image.open(path) as im:
   if run!='keepers':assert im.size==(900,900)
   step=max(1,im.width//150)
   p=np.asarray(im.convert('RGB'))[step//2::step,step//2::step,:].reshape(-1,3)
   result.append(hues(p))
 save=out/(run+'.json')
 save.with_suffix('.tmp').write_text(json.dumps(result))
 save.with_suffix('.tmp').replace(save)
 print(run,len(files),*(sum(a>=t for a,b in result) for t in [.02,.05,.10]),'little chroma',sum(b<.05 for a,b in result),flush=True)
if __name__=='__main__':
 for run in sys.argv[1:]:stats(run)
