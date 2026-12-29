"""Estimate centered rotational symmetry from image pixels, independent of graph operations."""
import json,cv2
from pathlib import Path
import numpy as np
from concurrent.futures import ThreadPoolExecutor
cv2.setNumThreads(1)
base=Path(__file__).resolve().parent
root=base/'../../../../../dist/graph-training/rloo/keeper-e10'
out=root/'radial-study'
out.mkdir(exist_ok=True)
def read(p):return json.loads(p.read_bytes())
ang=np.arange(360)*np.pi/180
radius=np.arange(3,95)[:,None]
maps=[(95.5+radius*f(ang)).astype('f') for f in (np.cos,np.sin)]
def symmetry(path):
 img=cv2.imread(str(path))
 img=cv2.resize(img,(192,192),interpolation=cv2.INTER_AREA)
 v=cv2.remap(img,*maps,cv2.INTER_LINEAR).astype('f')
 v-=v.mean((0,1),keepdims=True)
 sd=float(np.sqrt(np.mean(v*v)))
 if sd<2:return [0,0,0,0]
 ac=[]
 blur=cv2.remap(cv2.GaussianBlur(img,(21,21),3.6),*maps,cv2.INTER_LINEAR).astype('f')
 blur-=blur.mean((0,1),keepdims=True)
 for z in [v,cv2.GaussianBlur(v,(5,5),1.25),blur]:
    # Normalized angular autocorrelation over the disk.
    power=np.abs(np.fft.rfft(z,axis=1))**2
    c=np.fft.irfft(power.sum((0,2)))
    ac.append(c/max(c[0],1e-8))
 c=.5*(ac[0]+ac[1])
 scores=[np.interp(360*np.arange(1,j)/j,np.arange(360),c).mean() for j in range(3,25)]
 coarse=max(np.interp(360*np.arange(1,j)/j,np.arange(360),ac[2]).mean() for j in range(3,25))
 return [round(float(max(scores)),5),int(np.argmax(scores)+3),round(float(c.mean()),5),round(float(coarse),5)]
def process(key,rows,step=None,run='mmd9'):
 dst=(root/run/'radial' if run!='mmd9' else out)/(key+'.json')
 dst.parent.mkdir(exist_ok=True)
 if dst.exists() and 'coarse' in read(dst)[0]:return
 with ThreadPoolExecutor(5) as pool:
    for r,v in zip(rows,pool.map(symmetry,[(base/('grammar_'+run) if step else root)/ (r['file'].split('/',1)[1] if step else r['file']) for r in rows])):
        r['s'],r['order'],r['ring'],r['coarse']=v
 tmp=dst.with_suffix('.tmp');tmp.write_text(json.dumps(rows));tmp.replace(dst)
 print(key,len(rows),[sum(r['s']>=t for r in rows) for t in [.2,.35,.5,.65,.8,.95]],flush=True)
if __name__=='__main__':
 w=np.load(base/'keeper-estimator/kernel.npz')['w']
 m=read(root/'keeper-atlas/data.json')
 ids=np.load(base/'head-bench/keeper-atlas.npz')['index']
 tr=np.load(base/'keeper-mmd/meta.npz')['tr']
 assert np.array_equal(tr[np.isin(tr,ids)],ids) and len(w)==len(m)==2513
 process('keepers',[dict(file='keeper-atlas/'+r['sha']+'.webp',src=r['file'],w=float(v),q=r['scores']['base'],study=r['study']) for r,v in zip(m,w)])
 for n in [0,*read(root/'mmd9/run.json')['ready']]:
    if n:
        rows=[dict(file=f"mmd9/{n}/"+r['file'],q=r['q']) for r in read(root/f'mmd9/{n}/gallery.json') if r]
    else:
        rows=[]
        for j in range(4):
            f=base/f'grammar_pilot250/initial/eval{j}'
            a=np.load(f/'features.npz')
            for i,q in zip(a['ix'],a['q']):
                p=out/f'base-{j}-{i}.webp'
                if not p.exists():p.write_bytes((f/f'{i}.webp').read_bytes())
                rows.append(dict(file='radial-study/'+p.name,q=float(q)))
    process(str(n),sorted(rows,key=lambda r:-r['q']))

def checkpoint(step,run='mmd9'):
    # Called before gallery.json is published, after diagnostic renders are local.
    import gzip
    rows=[]
    for j in range(4):
        folder=base/f'grammar_{run}/{step}/reuse/eval{j}'
        for i,r in enumerate(json.load(gzip.open(folder/'rows.gz'))):
            if 'q' in r:
                rows.append(dict(file=f'{run}/{step}/reuse/eval{j}/{i}.webp',q=r['q']))
    process(str(step),sorted(rows,key=lambda r:-r['q']),step,run)
