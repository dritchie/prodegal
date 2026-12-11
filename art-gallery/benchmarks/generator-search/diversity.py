"""Batch-level variety, independent of seeds/parameters and aesthetic score direction."""
import json,sys,importlib.util,hashlib,subprocess
from pathlib import Path
import numpy as np,torch
from PIL import Image
from torchvision.transforms import Compose,Resize,CenterCrop,ToTensor,Normalize,InterpolationMode
root=Path('art-gallery/dist/generator-search');assets=Path('/private/tmp/prodegal-aesthetic');torch.set_num_threads(4)
if not torch.backends.mps.is_available():raise RuntimeError('Metal required')
spec=importlib.util.spec_from_file_location('original',assets/'APDDv2/models/clip/model.py');original=importlib.util.module_from_spec(spec);spec.loader.exec_module(original)
state=torch.load(assets/'artclip-score.pth',map_location='cpu',weights_only=True);vs={k.removeprefix('aesclip.visual.'):v for k,v in state.items() if k.startswith('aesclip.visual.')};width=vs['conv1.weight'].shape[0];patch=vs['conv1.weight'].shape[-1];layers=len({k.split('.')[2] for k in vs if k.startswith('transformer.resblocks.')});resolution=round((vs['positional_embedding'].shape[0]-1)**.5)*patch
visual=original.VisionTransformer(resolution,patch,width,layers,width//64,vs['proj'].shape[1]);visual.load_state_dict(vs,strict=True);visual=visual.float().eval().to('mps');axis=state['mlp.0.weight'].numpy().reshape(-1);axis=axis/np.linalg.norm(axis);del state,vs
transform=Compose([Resize(resolution,interpolation=InterpolationMode.BICUBIC),CenterCrop(resolution),ToTensor(),Normalize((.48145466,.4578275,.40821073),(.26862954,.26130258,.27577711))])
def color_descriptor(im):
 rgb=np.array(im.resize((96,96)),dtype=float)/255;rgb=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
 lms=rgb@np.array([[.4122214708,.2119034982,.0883024619],[.5363325363,.6806995451,.2817188376],[.0514459929,.1073969566,.6299787005]])
 lab=np.cbrt(lms)@np.array([[.2104542553,1.9779984951,.0259040371],[.793617785,-2.428592205,.7827717662],[-.0040720468,.4505937099,-.808675766]])
 c=np.hypot(lab[:,:,1],lab[:,:,2]);h=(np.arctan2(lab[:,:,2],lab[:,:,1])/(2*np.pi))%1
 ix=np.where(c<.025,0,1+np.minimum((h*12).astype(int),11)*3+np.digitize(c,[.07,.14]));hist=np.bincount(ix.ravel(),minlength=37).astype(float);hist/=hist.sum()
 return hist,float(np.mean(c)),float(np.mean(c<.025))
def distance_summary(d):
 n=len(d);pairs=d[np.triu_indices(n,1)];np.fill_diagonal(d,np.inf);return {'meanPairwise':float(pairs.mean()),'medianNearestNeighbor':float(np.median(d.min(1)))}
for item in sys.argv[1:]:
 p=root/'iterations'/item;m=json.loads((p/'manifest.json').read_text());rows=[r for r in m['rows'] if r['split']!='search'];cache=p/'visual-descriptors.npz'
 if cache.exists():
  z=np.load(cache);assert z['ids'].tolist()==[r['id'] for r in rows];emb=z['emb'];colors=z['colors'];chroma=z['chroma'];neutral=z['neutral']
 else:
  emb=[];colors=[];chroma=[];neutral=[]
  with torch.inference_mode():
   for r in rows:
    path=p/r['image']
    if not path.exists():path=Path('/private/tmp/prodegal-search/raw-images')/item/r['image']
    with Image.open(path) as source:
     im=source.convert('RGB');v=visual(transform(im).unsqueeze(0).to('mps')).cpu().numpy().reshape(-1);v=v-axis*np.dot(v,axis);v/=max(np.linalg.norm(v),1e-12);emb.append(v);h,c,n=color_descriptor(im);colors.append(h);chroma.append(c);neutral.append(n)
  emb=np.array(emb);colors=np.array(colors);chroma=np.array(chroma);neutral=np.array(neutral);np.savez_compressed(cache,ids=np.array([r['id'] for r in rows]),emb=emb,colors=colors,chroma=chroma,neutral=neutral)
 gd={r['id']:r for r in json.loads((p/'graph-diversity.json').read_text())};groups={}
 for split in sorted(set(r['split'] for r in rows)):
  ix=np.array([i for i,r in enumerate(rows) if r['split']==split]);rs=[rows[i] for i in ix];e=emb[ix];h=colors[ix];features=[gd[r['id']]['features'] for r in rs];keys=sorted({k for f in features for k in f});x=np.array([[f.get(k,0) for k in keys] for f in features],dtype=float);x/=x.sum(1,keepdims=True)
  limit=len(rs) if len(rs)>=512 else 48
  def metrics(z,kind):
   d=np.maximum(0,1-z@z.T) if kind=='cosine' else np.sqrt(np.maximum(0,1-np.sqrt(z)@np.sqrt(z).T))
   summary=distance_summary(d.copy());fixed=d[:limit,:limit].copy();np.fill_diagonal(fixed,np.inf);summary['medianNearestNeighbor']=float(np.median(fixed.min(1)));summary['nearestNeighborSampleCount']=min(limit,len(z));return summary
  groups[split]={'count':len(rs),'color':metrics(h,'hellinger'),'appearance':metrics(e,'cosine'),'graph':metrics(x,'hellinger'),'uniqueSkeletons':len(set(gd[r['id']]['skeleton'] for r in rs)),'meanRenderedChroma':float(chroma[ix].mean()),'meanNeutralPixelFraction':float(neutral[ix].mean()),'lowChromaPaletteFraction':float(np.mean([np.mean([v[1] for v in r['choices']['palette']['lch']])<.035 for r in rs]))}
 result={'metrics':groups,'definition':{'color':'Mean pairwise Hellinger distance between rendered OKLab hue/chroma histograms (37 bins, neutral included).','appearance':'Mean pairwise cosine distance between ArtCLIP visual embeddings after removing the linear aesthetic-score direction; a diagnostic, not an independent human judge.','graph':'Mean pairwise Hellinger distance over node-type and connected-type/port counts, normalized per graph; seeds and parameters ignored.','nearestNeighbor':'Median nearest-neighbor distance on all draws for expanded cohorts of 512 or more, first 48 otherwise. Compare equal-size cohorts only.','skeleton':'Unique recursively hashed labeled graph structures, ignoring numerical parameters and seeds.'}}
 (p/'diversity.json').write_text(json.dumps(result,indent=2));print(item,json.dumps(groups),flush=True)
