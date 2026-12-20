"""Frozen reranking of all successful step 750 images with through-500 weights."""
from head_controls import *
from PIL import Image
pool=Path('online/blind750')
imgs=[];feat=[]
for b in range(3):
    z=np.load(pool/f'750-{b}.npz')
    for i,t in zip(z['valid'],z['tips']):
        feat.append(t)
        imgs.append(f'750-{b}-{i}')
def measures(k):
    x=np.asarray(Image.open(pool/(k+'.webp')).convert('RGB'))/255.
    y=x@np.array([.2126,.7152,.0722])
    rms=y.reshape(12,16,12,16).std((1,3)).ravel()
    return (rms>.05).mean(),(rms.sum()**2)/(144*(rms@rms)) if rms.max()>1e-6 else 0., y.std()<.025
c=np.array([measures(k) for k in imgs])
tr=Q[:108];te=Q[108:]
wt=np.load(pool/'head.npz')['weight']
assert np.allclose(wt,fit_tiers(X,G[tr],Y[tr],W[tr]))
scores={'Linear':feat@wt,'Tuned':feat@fit_tiers(X,G[tr],Y[tr],W[tr],l2=.25)}
for name,proxy in [('DualSpread',Z['spread']),('DualArea',Z['area'])]:
    scores[name]=feat@dual(tr,te,.1,proxy,return_weight=True)
m=X@wt
slope=np.linalg.lstsq((C[A]-C[B])[tr].reshape(-1,2),(m[A]-m[B])[tr].ravel(),rcond=None)[0]
scores['Full']=scores['Linear']-c[:,:2]@slope
base=set(scores['Linear'].argsort()[-40:])
stats={}
for name,score in [('Pool',None),*scores.items()]:
    ix=score.argsort()[::-1][:40] if name!='Pool' else np.arange(len(c))
    r=c[ix]
    stats[name]=dict(active=float(r[:,0].mean()),spread=float(r[:,1].mean()),flat=int(r[:,2].sum()),overlap=len(base.intersection(ix)),files=[imgs[i] for i in ix[:8]])
    print(name,np.round(r.mean(0),3),stats[name]['overlap'],stats[name]['flat'])
Path('../../../../dist/graph-training/rloo/headstudy750/pool.json').write_text(json.dumps(stats))
