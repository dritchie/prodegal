"""Fit a fresh TIPS patch head on an exported Round 0 ballot. Run from reward_study."""
from pathlib import Path
import json,sys,hashlib,zipfile,io
import numpy as np
from PIL import Image
d=Path('online/round0')
manifest=json.loads(Path('../../../../dist/graph-training/rloo/online-00/groups.json').read_text())
def features():
    x=np.load(d/'tips.npy')[:,2].astype(float)
    assert x.shape==(160,768) and np.isfinite(x).all()
    with zipfile.ZipFile(d/'input.zip') as z:
        for i,k in enumerate(k for g in manifest for k in g['images']):
            im=Image.open(io.BytesIO(z.read(str(i)))).convert('RGB')
            assert k=='online-00/'+hashlib.sha256(im.tobytes()).hexdigest()[:20]
    return x/np.linalg.norm(x,axis=1,keepdims=True)
def parse(ballot,manifest=manifest,study='prodegal-online-round-00'):
    assert ballot['study']==study and len(ballot['votes'])==len(manifest)==40
    groups=[]; keep=[]
    for i,(g,v) in enumerate(zip(manifest,ballot['votes'])):
        assert v['family']==g['family'] and v['images']==g['images'] and v['group']==i+1
        assert v['keep'] is None or type(v['keep']) is bool
        if v['reason'] is not None:
            assert v['reason'] in ('equal','similar','mismatch','skip','reject')
            assert v['best']==v['worst']==v['keep']==None and not v['keepAsked']
            continue
        assert v['keepAsked'] and v['best']!=v['worst']
        a,b=[g['images'].index(v[k])+4*i for k in ('best','worst')]
        c,e=[j for j in range(i*4,i*4+4) if j not in (a,b)]
        groups.append([(a,b),(a,c),(a,e),(c,b),(e,b)])
        if v['keep'] is not None:keep.append((a,v['keep']))
    return np.array(groups),keep
def fit(x,groups,*,trace=None,l2=1.):
    a,b=groups.reshape(-1,2).T
    z=x[a]-x[b]
    w=np.zeros(x.shape[1])
    rate=1/(l2+.25*np.linalg.norm(z@z.T))
    for iteration in range(10000):
        grad=l2*w-z.T@(1/(1+np.exp(z@w)))
        converged=np.linalg.norm(grad)<1e-7
        if trace is not None:trace(iteration,w,converged)
        if converged:return w
        w-=rate*grad
    raise ArithmeticError('Head did not converge')
def run(ballot,save=False):
    x=features()
    groups,keep=parse(ballot)
    if len(groups)<2:raise ValueError('Need at least two rankings for out-of-fold comparison')
    hits=[]
    for fold in np.array_split(np.random.default_rng(742).permutation(len(groups)),min(5,len(groups))):
        w=fit(x,np.delete(groups,fold,axis=0))
        a,b=groups[fold].reshape(-1,2).T
        hits.extend((x[a]@w>x[b]@w).tolist())
    w=fit(x,groups)
    if save:np.savez(d/'head.npz',weight=w,keep=np.array(keep),groups=groups)
    print(len(groups),'rankings,',len(hits),'pairs, grouped CV',round(np.mean(hits),3),sum(v for _,v in keep),'kept of',len(keep))
if __name__=='__main__':run(json.loads(Path(sys.argv[1]).read_text()),True)
