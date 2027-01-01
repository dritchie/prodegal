"""Fit on the first blind review, evaluate on the second. No new votes."""
from keeper_survey import np,expit,out,s,y,json,shift,cost
from keeper_correction import hits,at,blind,table,header
from keeper_five_curve import paired
from pathlib import Path
from PIL import Image
out=out.parent/'keeper-featuretransfer'
a=dict(np.load(out/'scores.npz'))
g=np.load(out.parent/'keeper-within/scores.npz')['group']
early,late=blind[:1500],blind[1500:]
def hashes(f):return set(json.loads(Path(f+'/votes.json').read_text())['hashes'])
assert not hashes('keeper_e10_live/direct1750-3620')&hashes('blind6000')
np.testing.assert_allclose(s[blind],a.pop('s'),atol=.0003)
names={'joint':'Joint','weak':'Joint · small change','strong':'Joint · large change','tips':'TIPS','sig':'SigLIP','dino':'DINOv2'}
models={'Original':s}
for k,name in names.items():
    pred=s.astype(float).copy()
    pred[blind]=a[k]
    models[name]=pred
def loss(z):
    return np.logaddexp(0,z[late])-y[late]*z[late]
def row(name,z):
    i=late
    p=i[y[i]]
    fp=cost(z,i)
    return [name,hits(z,i),sum((z[p]>=0)&(s[p]<0)),sum((z[p]<0)&(s[p]>=0)),fp,at(s,i,fp),at(z,i,cost(s,i)),sum((s[p]<-1)&(z[p]>=0)),f'{expit(z[i]).mean():.1%}',f'{loss(z).mean():.4f}']
def adjust(z):
    return z+shift(z,early,cost(s,early))
native=[row(k,z) for k,z in models.items()]
budget=[row(k,adjust(z)) for k,z in models.items()]
print('calibrated',native)
print('threshold',budget)
z=models['Joint']
u=adjust(z)
rng=np.random.default_rng(931)
delta=loss(z)-loss(s)
ci=np.percentile(delta[rng.integers(len(late),size=(2000,len(late)))].mean(1),[2.5,97.5])
lo,hi=paired(dict(Original=s,Specialists=z),y,late,cost(s,late))
print('intervals',ci,lo,hi)
cols=['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard hits','Mean score','Log loss']
html=header+f"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-caltransfer.html">CALIBRATION</a></small>
<h1>Transferring feature weights</h1>
<p><b>Earlier votes improved log loss, with no advantage at the original false-positive count.</b> The joint change found 105 keepers at 116 false positives, versus 111 originally. Among the largest losses are concentric and wavy contours. The earlier cutoff recovers some sparse compositions, but also promotes rejected branching shapes.</p><p>We used 152 keepers and 1,348 passes from the earlier blind study to fit additive feature weights and an intercept on top of the original score. All results here are from the later 1,500 images, including 198 keepers. No archived image hashes overlap. These reviews have informed previous experiments and are not a fresh test.</p>
<p>The primary model changes TIPS and SigLIP jointly with L2 penalty coefficient 1. Small and large changes use coefficients 10 and 0.1 respectively. Single-encoder changes use coefficient 1. DINOv2 adds a new feature source. No encoder was retrained.</p>
<h2>Fitted scores at 50%</h2>"""+table(cols,native)+f"""
<p>FP counts accepted passes. Bias only gives the original ranking at each row’s observed cost. Equal FP uses 116 false positives. Both controls are retrospective. Hard hits started below 26.9%. The primary model’s paired 95% interval for extra hits at equal cost was {lo:+d} to {hi:+d}. For change in log loss it was {ci[0]:+.4f} to {ci[1]:+.4f}. Intervals use 2,000 image resamples and may be too narrow for related images.</p>
<h2>Earlier cutoff transferred to Blind 6000</h2>
<p>Each earlier image was scored by a fit excluding its fold in a five-way split. We chose one offset per model to allow 71 false positives in those earlier predictions and applied it to the final fit on all earlier votes. Adjusted scores are not calibrated probabilities.</p>"""+table(cols,budget)
rows=[]
for n in [30,58,90,116,150,200]:
    rows.append([n,*[at(p,late,n) for p in models.values()]])
print('costs',rows)
html+='<h2>Later keeper hits at equal cost</h2>'+table(['FP',*models],rows)
man=json.loads((out.parent/'live/blind-direct6000-v2/manifest.json').read_text())
sheet=Image.new('RGB',(800,640))
html+='<h2>Blind 6000 examples</h2><p>Largest changes among threshold crossings for the primary joint fit. Captions show original → adjusted scores. Open each artwork for its archived original.</p>'
for r,(label,p,mask) in enumerate([('Keepers lost after joint adaptation',z,y&(s>=0)&(z<0)),('Passes removed after joint adaptation',z,~y&(s>=0)&(z<0)),('Keepers recovered with the earlier cutoff',u,y&(s<0)&(u>=0)),('New false positives with the earlier cutoff',u,~y&(s<0)&(u>=0))]):
    ids=late[mask[late]]
    html+=f'<h3>{label} · {len(ids)}</h3><article>'
    for col,k in enumerate(ids[np.argsort(-abs(expit(s[ids])-expit(p[ids])))[:5]]):
        num=int(k)-28588
        path=f'live/blind-direct6000-v2/{man[num]["file"]}.webp'
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*r))
        html+=f'<div><a href="{path}"><img src="{path}" alt="Draw {num}"></a><small>#{num} · group {g[k]+1}</small><br>{expit(s[k]):.1%} → {expit(p[k]):.1%}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
(out.parent/'keeper-featuretransfer.html').write_text(html+'</html>')
