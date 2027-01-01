"""Spatial readouts and layout controls on the existing frozen benchmark."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,json
from scipy.stats import rankdata
from PIL import Image
out=out.parent/'keeper-spatial'
a=dict(np.load(out/'scores.npz'))
ev=a['ev']
val=np.load('balanced/fits/linear-False.npz')['valid']
blind=np.arange(27088,30088)
assert np.array_equal(ev,np.r_[val,te,blind])
np.testing.assert_allclose(s[ev],a['s'],atol=.0003)
hard=s<-1
v=val[hard[val]]
def hits(z,i):return int(np.sum((z[i]>=0)&y[i]))
def auc(z,i):
    n=sum(y[i])
    return (rankdata(z[i])[y[i]].sum()-n*(n+1)/2)/(n*(len(i)-n))
def full(z):
    u=np.full(len(y),np.nan)
    u[ev]=z
    return u
keys={'pool':'Pooled','bag':'Unordered patches','grid':'Intact grid','shuffle':'Trained shuffled','scrambled':'Shuffled at test'}
raw={k:full(a[k].mean(0).astype(float)) for k in keys}
models={'Original':s}
second={}
settings={}
for k,name in keys.items():
    z=raw[k]
    b=shift(z,val,45)
    c=shift(z,v,15)
    models[name]=z+b
    second[name]=np.where(hard,np.maximum(s,z+c),s)
    settings[k]=dict(bias=b,rescue_bias=c)
    assert cost(models[name],val)==45 and cost(second[name],val)==60
(out/'settings.json').write_text(json.dumps(settings,indent=2))
prev=np.load(out.parent/'keeper-hard/scores.npz')
assert np.array_equal(ev,prev['ev'])
pooled=full(prev['pooled'])
second={'Prior detector':np.where(hard,np.maximum(s,pooled+shift(pooled,v,15)),s),**second}
splits=[('Blind reviews',blind),('Survey holdout',te),('Blind 1750–3620',blind[:1500]),('Blind 6000',blind[1500:]),('Selection',val)]
def result(z,i):
    p=i[y[i]]
    fp=cost(z,i)
    return [hits(z,i),hits(z,i[hard[i]]),int(sum((s[p]<0)&(z[p]>=0))),int(sum((s[p]>=0)&(z[p]<0))),fp,hits(s+shift(s,i,fp),i),hits(z+shift(z,i,cost(s,i)),i),f'{auc(z,i):.4f}']
def matched(z,i,n):return hits(z+shift(z,i,n),i)
def table(headers,rows):
    return '<section><table><thead><tr>'+''.join(f'<th>{h}</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{v}</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table></section>'
html="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Spatial keeper study</title>
<style>body{margin:4vw auto;padding:0 4%;max-width:1060px;background:#14181b;color:#eeeae4;font:16px/1.55 system-ui}h1{font:clamp(32px,5vw,58px) Georgia;margin:14px 0}h2{margin-top:40px}small,a,summary{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042;white-space:nowrap}td:first-child,th:first-child{text-align:left}tr:hover{background:#253337}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}img{width:100%;display:block}p{max-width:84ch}summary{cursor:pointer;padding:12px 0}details{border-bottom:1px solid #384042}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-embedding.html">PREVIOUS EMBEDDINGS</a></small>
<h1>Does patch layout help?</h1>
<p><b>No reliable benefit from layout.</b> At 187 false positives the intact grid found 127 blind keepers, compared with 133 pooled and 125 trained shuffled. Shuffling only at evaluation still gave 127. Intact layout boosted some tightly repeated motifs and directional linework, including both keepers and rejected images. The separate hard-image gate recovered no blind keepers with the intact grid.</p><p>We compare SigLIP block 8 and final features on the same 14 × 14 grid. The pooled model averages before classification. Unordered patches retain individual features and ignore their order. Intact grid applies two 3 × 3 convolutions with image coordinates. The two shuffle controls randomize locations throughout training and evaluation, or only during evaluation of the intact model.</p>
<p>SigLIP already mixes spatial context into individual tokens. Shuffling tests how much the new classifier uses layout after encoding. It does not remove all spatial information.</p>
<h2>At the 50% threshold</h2><p>The intercept of each new model allows 45 false positives on selection data. The original retains its existing intercept. Scores are not calibrated. FP counts accepted passes. Bias only counts hits for the original ranking at the row’s observed FP count. Equal FP counts each ranking’s hits at the original FP count. Both comparisons are retrospective. Hard keepers originally scored below 26.9%.</p>"""
for title,i in splits:
    rows=[[name,*result(z,i)] for name,z in models.items()]
    print(title,rows)
    html+=f'<details {"open" if title in ["Blind reviews","Survey holdout"] else ""}><summary>{title} · {y[i].sum()} keepers</summary>'+table(['Model','Hits','Hard hits','Gained','Lost','FP','Bias only','Equal FP','AUC'],rows)+'</details>'
html+='<h2>Second chance for hard keepers</h2><p>Only images originally below 26.9% may be promoted. Each cutoff allows 15 extra selection false positives. The final two columns retrospectively match the prior detector’s cost within the hard subset.</p>'
rows=[]
for name,z in second.items():
    u=pooled if name=='Prior detector' else raw[next(k for k in keys if keys[k]==name)]
    row=[name,hits(z,v)]
    eq=[]
    for i in [blind,te]:
        h=i[hard[i]]
        row.extend([hits(z,h),cost(z,h)])
        eq.append(matched(u,h,cost(second['Prior detector'],h)))
    rows.append(row+eq)
print('Hard',rows)
html+=table(['Detector','Selection hits','Blind / 100','Extra FP','Survey / 180','Extra FP','Blind at 27 FP','Survey at 12 FP'],rows)
html+='<h2>Variation across seeds</h2><p>Each cell gives the three separate runs at the original false-positive count. All other tables use averaged logits before adjusting the intercept.</p>'
rows=[]
for k,name in keys.items():
    rows.append([name,*[' · '.join(str(matched(full(d),i,cost(s,i))) for d in a[k]) for i in [blind,te]]])
print('Seeds',rows)
html+=table(['Model','Blind at 187 FP','Survey at 45 FP'],rows)
# Pair images across rankings and estimate threshold uncertainty.
from keeper_five_curve import paired
rows=[]
for title,i in splits[:4]:
    n=cost(s,i)
    for label in ['Pooled','Unordered patches','Trained shuffled','Original']:
        pair=dict(Original=models[label],Specialists=models['Intact grid'])
        delta=matched(pair['Specialists'],i,n)-matched(pair['Original'],i,n)
        lo,hi=paired(pair,y,i,n)
        rows.append([title,label,delta,f'{lo:+d} to {hi:+d}'])
print('Intervals',rows[:8])
html+='<details><summary>Paired uncertainty for the intact grid</summary><p>Extra hits at the original false-positive count versus each control. Intervals use 2,000 stratified image-level resamples with thresholds recalculated. Closely related images can make these intervals too narrow.</p>'+table(['Review','Control','Extra hits','95% interval'],rows)+'</details>'
html+='<h2>Where layout changes the score</h2><p>Blind reviews with the largest changes when patch locations are shuffled at inference. Both columns use the intact grid’s original selection intercept here. Each caption goes from intact to shuffled. Open an image to inspect the archived original.</p>'
man=[json.loads((out.parent/f'live/blind-direct{tag}-v2/manifest.json').read_text()) for tag in ['1750-3620','6000']]
sheet=Image.new('RGB',(800,640))
z=models['Intact grid']
u=raw['scrambled']+settings['grid']['bias']
for r,(title,mask) in enumerate([('Keeper · intact higher',y&(z>u)),('Pass · intact higher',~y&(z>u)),('Keeper · shuffled higher',y&(z<u)),('Pass · shuffled higher',~y&(z<u))]):
    ids=blind[mask[blind]]
    html+=f'<h3>{title}</h3><article>'
    for col,k in enumerate(ids[np.argsort(-abs(expit(z[ids])-expit(u[ids])))[:5]]):
        j,num=divmod(int(k)-27088,1500)
        tag=['1750-3620','6000'][j]
        path=f'live/blind-direct{tag}-v2/{man[j][num]["file"]}.webp'
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*r))
        html+=f'<div><a href="{path}"><img src="{path}" alt="{tag} draw {num}"></a><small>{tag} · #{num}</small><br>{expit(z[k]):.1%} → {expit(u[k]):.1%}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
html+='''<h2>Study design</h2><p>We estimated 64 principal components per layer from eight positions per training image, standardized each component and concatenated the two views. Each head trained for 320 updates with 32 keepers and 96 passes per batch. The same three seeds and batches were used across heads. The 18,129 construction images exclude 3,596 selection examples. The original head saw both, and uses both TIPS and SigLIP. Only the four new heads isolate the readout comparison. The archived reviews and survey have been used repeatedly. Treat these results as exploratory.</p><a href="keeper-spatial/settings.json">Selection offsets</a></html>'''
(out.parent/'keeper-spatial.html').write_text(html)
