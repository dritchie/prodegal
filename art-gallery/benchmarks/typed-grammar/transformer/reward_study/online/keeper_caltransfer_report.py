"""Fit on the first blind review, evaluate on the second. No new votes."""
from keeper_survey import np,expit,out,s,y,json,shift,cost
from keeper_correction import hits,at,blind,table,header
from keeper_five_curve import paired
from pathlib import Path
from PIL import Image
out=out.parent/'keeper-caltransfer'
a=dict(np.load(out/'scores.npz'))
g=np.load(out.parent/'keeper-within/scores.npz')['group']
early,late=blind[:1500],blind[1500:]
def hashes(f):return set(json.loads(Path(f+'/votes.json').read_text())['hashes'])
assert not hashes('keeper_e10_live/direct1750-3620')&hashes('blind6000')
G=np.eye(12)[g]
X=np.column_stack([np.ones(len(s)),s,G,G*s[:,None]])
names={'offset':'Intercept','global':'Global slope','group':'Group offsets','slopes':'Group slopes'}
models={'Original':s}
for k,w in a.items():
    models[names[k]]=s+X[:,:len(w)]@w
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
z=models['Group offsets']
u=adjust(z)
rng=np.random.default_rng(931)
delta=loss(z)-loss(s)
ci=np.percentile(delta[rng.integers(len(late),size=(2000,len(late)))].mean(1),[2.5,97.5])
lo,hi=paired(dict(Original=s,Specialists=z),y,late,cost(s,late))
print('intervals',ci,lo,hi)
cols=['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard hits','Mean score','Log loss']
html=header+f"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-shift.html">DISTRIBUTION CHECK</a></small>
<h1>Can earlier votes calibrate the next review?</h1>
<p><b>Calibration improved probability estimates but reduced keeper coverage.</b> Global slope gave the lowest later log loss. Visual-group adjustments lost eight hits at equal cost. Several intricate dark contour compositions fell below 50%. Resetting the cutoff recovered some soft color fields but also promoted faceted patterns that received pass votes.</p><p>Fit on 1,500 images from Blind 1750–3620 (152 keepers). Evaluate on the 1,500 images from Blind 6000 (198 keepers). The two sets have no identical archived image hashes. Both sets have informed earlier experiments. This is an exploratory replay.</p>
<h2>At the calibrated 50% threshold</h2>
<p>Original uses the frozen linear score. Intercept shifts it by a constant. Global slope adjusts slope and intercept. Group offsets adds twelve regularized visual-group biases, and Group slopes also allows the slope to vary. The primary model is Group offsets. Lower log loss indicates better probabilistic predictions. The observed keeper rate is 13.2%.</p>"""+table(cols,native)+f"""
<p>FP counts accepted passes. Bias only counts original hits at each row’s FP count. Equal FP uses each ranking at 116 false positives. Both comparisons use later labels retrospectively. Hard hits originally scored below 26.9%. The 95% paired interval for the primary model’s log-loss difference is {ci[0]:+.4f} to {ci[1]:+.4f}, and for extra hits at equal cost is {lo:+d} to {hi:+d}. We resampled images 2,000 times. Correlated artwork may narrow these intervals.</p>
<h2>Preserve the earlier acceptance cost</h2><p>Choose an additional offset per model to allow 71 false positives on the first review, then freeze it. This changes the decision cutoff, so the resulting scores no longer have the same probability interpretation.</p>"""+table(cols,budget)
rows=[]
for k in range(12):
    i=late[g[late]==k]
    j=early[g[early]==k]
    rows.append([k+1,len(j),f'{a["group"][2+k]:+.2f}',len(i),f'{y[i].mean():.1%}',f'{expit(s[i]).mean():.1%}',f'{expit(z[i]).mean():.1%}',hits(s,i),hits(u,i)])
html+='<h2>Later outcomes by group</h2><p>Group adjustment is in logit units, in addition to the common slope and intercept. The last column uses the cutoff set from the first review.</p>'+table(['Group','Earlier count','Adjustment','Later count','Keeper rate','Original mean','Calibrated mean','Original hits','Adjusted hits'],rows)
man=json.loads((out.parent/'live/blind-direct6000-v2/manifest.json').read_text())
sheet=Image.new('RGB',(800,640))
html+='<h2>Blind 6000 examples</h2><p>Largest changes among threshold crossings. Captions show original → adjusted scores. Open each artwork for its archived original.</p>'
for r,(label,p,mask) in enumerate([('Keepers lost after calibration',z,y&(s>=0)&(z<0)),('Passes removed after calibration',z,~y&(s>=0)&(z<0)),('Keepers recovered with the earlier cutoff',u,y&(s<0)&(u>=0)),('New false positives with the earlier cutoff',u,~y&(s<0)&(u>=0))]):
    ids=late[mask[late]]
    html+=f'<h3>{label} · {len(ids)}</h3><article>'
    for col,k in enumerate(ids[np.argsort(-abs(expit(s[ids])-expit(p[ids])))[:5]]):
        num=int(k)-28588
        path=f'live/blind-direct6000-v2/{man[num]["file"]}.webp'
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*r))
        html+=f'<div><a href="{path}"><img src="{path}" alt="Draw {num}"></a><small>#{num} · group {g[k]+1}</small><br>{expit(s[k]):.1%} → {expit(p[k]):.1%}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
(out.parent/'keeper-caltransfer.html').write_text(html+'</html>')
