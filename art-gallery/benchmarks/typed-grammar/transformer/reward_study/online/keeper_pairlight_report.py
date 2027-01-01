from keeper_opbias_report import *
from keeper_opaudit import attach
from zipfile import ZipFile
from io import BytesIO
out=out.parent/'keeper-pairlight'
out.mkdir(exist_ok=True)
def descriptor(im):
    im=im.convert('RGB').resize((224,224),Image.Resampling.BILINEAR).convert('L')
    v=np.asarray(im)/255.
    coarse=np.asarray(im.resize((14,14),Image.Resampling.BOX))/255.
    return [v.mean(),v.std(),np.partition(v.ravel(),int(v.size*.95))[int(v.size*.95)],coarse.std()/max(v.std(),1e-10)]
with ZipFile('../models163/lighting/paired.zip') as archive:
    files=archive.namelist()
    assert all(a.replace('-0.webp','-1.webp')==b for a,b in zip(files[::2],files[1::2]))
    pair=np.array([descriptor(Image.open(BytesIO(archive.read(f)))) for f in files]).reshape(-1,2,4)
features=[]
for key in ('lightgate','structure'):
    data=np.load(out.parent/f'keeper-{key}/scores.npz')
    np.testing.assert_array_equal(data['ev'],q['ev'])
    features.append(data['x'])
X=np.column_stack((features[0],features[1][:,0]))
scale=X[val].std(0)
delta=(pair[:,0]-pair[:,1])/scale
direction=delta.mean(0)
print(len(pair),direction,((delta@direction)>0).sum())
v=enc['parts'][:,7]
res=v-v[val].mean()-(s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1)
res=np.clip(res/res[val].std(),-2,2)
models={'Original':s,'Peak agree':anchor}
for key,vec in [('Paired',direction),('Contrast',np.array([0,1,0,0]))]:
    d=((X-X[val].mean(0))/scale)@vec
    d=np.clip(d/d[val].std(),-2,2)
    for weight in ([0,.1,.2,-.1] if key=='Paired' else [.1]):
        name=f'{key} {weight:g}'
        z=anchor.copy()
        pos=z>0
        z[pos]*=np.exp(-.25*res[pos]-weight*d[pos])
        assert (z>=0).tolist()==(anchor>=0).tolist()
        models[name]=z
primary='Paired 0.1'
z=models[primary]
publish(out,models,z-s,f"""<h1>Lighting cues from matched renderings</h1>
<p>The primary correction left paint relief at 74% of the top 50 and increased the keeper gap to 2.1 points. A bright embossed texture entered the top five while a concentric triangle remained first. Contrast alone reduced the gap but lost three top-50 keepers.</p><p>Compare {len(pair)} archived relief paint renderings to the same graphs using palette application. The mean change in grayscale mean, deviation, 95th percentile and coarse-to-total contrast, in selection standard deviations, is {direction.round(3)}. Project images onto that direction and standardize on selection. This proxy can also respond to unrelated texture and contrast.</p>
<p>For positive logits retain the SigLIP block 10 adjustment, then multiply by exp(−weight × proxy), clipping the standardized proxy at ±2. Paired 0 repeats the block 10 baseline. Contrast uses grayscale deviation only. Primary test Paired 0.1. Scoring uses no graph labels. Scores are uncalibrated. Selection was seen by the original head and reviews informed choices. Equal FP and bias-only comparisons are retrospective. Hard hits started below 26.9%.</p>""")
attach(out,models,primary)
