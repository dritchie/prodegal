"""Prepare the 160 new native images and matched split for encoder experiments."""
from balanced_results import *
import head_comparison1250 as bm
import io,zipfile
from PIL import Image
D=Path('online/spatial1250')
data=[load(f,read(f/'votes.json')) for f in (old,d)]
plans=[read(f/'plan.json') for f in (old,d)]
xx=np.vstack([X]+[a[0] for a in data])
gg=np.concatenate([G]+[r[1]+len(X)+160*i for i,r in enumerate(data)])
yy=np.vstack([Y]+[r[2] for r in data])
ww=np.vstack([W]+[r[3] for r in data])
family=np.r_[roots,[anchors[p['anchor']]['group'] for plan in plans for p in plan]]
ok=~np.isin(family,reserved)
kind=np.repeat([0,1,2],[len(G),40,40])
ordinary=np.r_[bm.ordinary,np.zeros(80,bool)]&ok
fold=np.random.default_rng(750).permutation(320)[family]%10
assert ok.sum()==323 and len(set(family[~ok]))==10 and np.sum(yy[ordinary]==1)==994
assert not set(family[ok])&set(family[~ok])
np.savez(D/'split.npz',x=xx,g=gg,y=yy,w=ww,ok=ok,kind=kind,ordinary=ordinary,fold=fold,family=family)
with zipfile.ZipFile(D/'inputs.zip','w') as z:
    features=np.load(d/'full_features.npz')
    for i,k in enumerate(features['keys']):
        raw=(out/'detail'/(k+'.webp')).read_bytes()
        assert hashlib.sha256(raw).hexdigest()==features['hashes'][i]
        buf=io.BytesIO()
        Image.open(io.BytesIO(raw)).convert('RGB').resize((224,224),Image.Resampling.BILINEAR).save(buf,'WEBP',lossless=True,method=0)
        z.writestr('S'+str(i),buf.getvalue())
