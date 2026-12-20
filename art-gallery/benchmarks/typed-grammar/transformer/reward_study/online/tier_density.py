"""Compare held-out rankings by fraction of the image with local contrast."""
from pathlib import Path
from itertools import combinations
import json,numpy as np
from PIL import Image
from tiers import fit_tiers
root=Path('../../../../dist/graph-training/rloo')
d=Path('online/blind750')
h=np.load(d/'refit.npz')
X,G,Y,W=[h[k] for k in ('x','groups','targets','weights')]
assert X.shape==(640,768) and G.shape==(141,6,2)
paths=[]
for study in ['fresh00','blind250','blind500','blind750']:
    p=root/('online-'+study)
    files=[Path(k).name for g in json.loads((p/'groups.json').read_text()) for k in g['images']]
    z=np.load('online/'+study+'/full_features.npz')
    assert list(z['keys'])==files and np.allclose(z['x'],X[len(paths):len(paths)+len(files)])
    paths.extend(p/'detail'/(f+'.webp') for f in files)
def active(f):
    with Image.open(f) as im:
        a=np.asarray(im.convert('RGB').resize((192,192),Image.Resampling.LANCZOS))/255.
    y=a@np.array([.2126,.7152,.0722])
    rms=y.reshape(12,16,12,16).std((1,3)).ravel()
    spread=(rms.sum()**2)/(144*(rms@rms)) if rms.max()>1e-6 else 0.
    return (rms>.05).mean(),y.std(),spread
area,sd,spread=np.array([active(p) for p in paths]).T
tiers=np.where(area<=.25,0,np.where(area>=.75,2,1))
g=G[:,:,0].min(1)//4
scores=np.zeros(len(X))
for i,j in enumerate(g):
    mask=np.arange(len(g))!=i
    sl=slice(4*j,4*j+4)
    scores[sl]=X[sl]@fit_tiers(X,G[mask],Y[mask],W[mask])
a,b=G.transpose(2,0,1)
for label,ok in [('all',sd>=0),('nonflat',sd>=.025)]:
    print(label)
    for i in range(3):
        for j in range(i,3):
            ix=(Y==1)&ok[a]&ok[b]&(((tiers[a]==i)&(tiers[b]==j))|((tiers[b]==i)&(tiers[a]==j)))
            better=a[ix];worse=b[ix]
            wins=scores[better]>scores[worse]
            print(i,j,'sets',ix.any(1).sum(),'strict',ix.sum(),'correct',wins.sum(),'human lower',sum(tiers[better]==i),'model lower',sum(tiers[np.where(wins,better,worse)]==i))
    keep=h['keep']
    for i in range(3):
        ix=keep[(tiers[keep[:,0]]==i)&ok[keep[:,0]]]
        print(i,'kept',ix[:,1].sum(),len(ix))
for i in [0,2]:
    selected=h['keep'][(tiers[h['keep'][:,0]]==i)&(h['keep'][:,1]==1),0]
    print('keepers',i,selected)
    for k in selected:
        j=k//4*4
        print(k,round(area[k],2),round(sd[k],2),1+sum(scores[j:j+4]>scores[k]))
np.savez(d/'density.npz',spread=spread,area=area,sd=sd,scores=scores,paths=list(map(str,paths)))

# Contrast distribution is a proxy for spatial concentration, not a style label.
a,b=G.transpose(2,0,1)
ix=(Y==1)&(spread[a]>0)&(spread[b]>0)&(np.minimum(spread[a],spread[b])<=.5)&(np.maximum(spread[a],spread[b])>=.8)
pairs=[]
for i,j in zip(a[ix],b[ix]):
    low,high=sorted([int(i),int(j)],key=lambda k:spread[k])
    pairs.append(dict(set=int(i)//4,files=[str(paths[k].relative_to(root)) for k in [low,high]],spread=spread[[low,high]].tolist(),
        human=int(i!=low),model=int(scores[low]<scores[high])))
(root/'online-blind750/density.json').write_text(json.dumps(pairs))
