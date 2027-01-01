"""Evaluate the second chance for low-scoring images with fixed cutoffs."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,m,json
from PIL import Image
out=out.parent/'keeper-hard'
data=dict(np.load(out/'scores.npz'))
ev=data.pop('ev')
np.testing.assert_allclose(data.pop('s'),s[ev],atol=.0003)
val=np.load('balanced/fits/linear-False.npz')['valid']
blind=np.arange(27088,30088)
assert np.array_equal(ev,np.r_[val,te,blind])
low=s<-1
def hits(z,i):return int(np.sum((z[i]>=0)&y[i]))
def promote(u):
    z=np.full(len(s),-np.inf)
    z[ev]=u
    z[~low]=-np.inf
    return z
det={k:promote(v) for k,v in data.items()}
names={'mixed':'Combined · 6','dino':'DINO · 6','joint':'TIPS + SigLIP · 6','pooled':'Combined · 1'}
v=val[low[val]]
def pick(n):
    choices=[]
    for name,z in det.items():
        b=shift(z,v,n)
        assert cost(z+b,v)==n
        choices.append((hits(z+b,v),name,b))
    return max(choices)
# Primary selection rule fixed at fifteen additional validation false positives.
_,winner,bias=pick(15)
def combine(name,b,offset=0):
    return np.maximum(s+offset,det[name]+b)
model=combine(winner,bias)
control=shift(s,val,cost(s,val)+15)
fixed=shift(s,val,cost(s,val)-15)
prior=s.copy()
prior[ev]+=np.load(out.parent/'keeper-five/scores.npz')['experts']
models={'Original':s,'Prior specialists':prior,'Bias only':s+control,'Reallocated':combine(winner,bias,fixed),'Second chance':model}
for n in [5,30,45,90]:
    _,key,b=pick(n)
    models[f'Extra {n} · {key}']=combine(key,b)
with (out/'selection.json').open('w') as f:json.dump(dict(winner=winner,offset=bias,gate=-1,base_offset=0,reallocated=fixed),f)
print(winner,bias)
def result(z,i):
    p=i[y[i]]
    k=cost(z,i)
    def matched(u):return hits(u+shift(u,i,k),i)
    return [hits(z,i),hits(z,i[low[i]]),sum((s[p]>=0)&(z[p]<0)),k,matched(s),matched(prior)]
splits=[('Blind reviews',blind),('Survey holdout',te),('Blind 1750–3620',blind[:1500]),('Blind 6000',blind[1500:]),('Selection',val)]
for title,i in splits:
    print(title,sum(y[i]&low[i]))
    for name,z in models.items():print(name,*result(z,i))
print('conditional')
for name,z in {**det,'original':s,'prior':prior}.items():
    print(name,[hits(z+shift(z,v,15),i[low[i]]) for _,i in splits],hits(z+shift(z,v,15),v))
def table(headers,rows):
    return '<section><table><thead><tr>'+''.join(f'<th>{h}</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{v}</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table></section>'
html="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Hard keeper recovery</title>
<style>body{margin:4vw auto;padding:0 4%;max-width:1060px;background:#14181b;color:#eeeae4;font:16px/1.55 system-ui}h1{font:clamp(32px,5vw,58px) Georgia;margin:14px 0}h2{margin-top:40px}small,a,summary{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042;white-space:nowrap}td:first-child,th:first-child{text-align:left}tr:hover{background:#253337}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}img{width:100%;display:block}p{max-width:84ch}summary{cursor:pointer;padding:12px 0}details{border-bottom:1px solid #384042}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-five.html">FIVE APPROACHES</a></small>
<h1>A second chance below 27%</h1>
<p>The selected detector recovered <b>6 of 100 hard keepers</b> across two blind reviews, three in each. It also accepted 27 extra passes. On the survey it recovered 4 of 180 hard keepers with 12 extra passes. The extra hits changed which works made the cut, with little benefit to overall coverage at equal cost.</p>
<p>Only images with an original logit below −1 (26.9%) can be promoted. The higher of the original and adjusted specialist scores wins. Scores are sigmoid outputs, not calibrated probabilities. This rule preserves every prior acceptance by construction.</p>
<h2>All images at 50%</h2><p>Hard hits count accepted keepers originally below 26.9%. Lost counts previously accepted keepers. FP counts accepted passes. The last two columns retrospectively shift the original and earlier specialist thresholds to match that row’s FP count. Those comparisons use evaluation labels.</p>
<p>Second chance allows 15 additional selection false positives. Bias only gives the same allowance to a shift of the original model. Reallocated tightens the original threshold to free 15 slots. Extra rows vary the allowance and reselect the detector on the selection split.</p>"""
for title,i in splits:
    html+=f'<details {"open" if title in ["Blind reviews","Survey holdout"] else ""}><summary>{title} · {sum(y[i])} keepers, {sum(y[i]&low[i])} hard</summary>'
    html+=table(['Model','Hits','Hard hits','Lost','FP','Original at FP','Prior at FP'],[[name,*result(z,i)] for name,z in models.items()])+'</details>'
html+='<h2>Are the hardest hits different?</h2><p>Restrict every ranking to original scores below 26.9%. Each row uses the same number of false positives as the selected detector within that subset. Unique counts the selected detector’s hits missed by the original ranking under this restriction.</p>'
rows=[]
for title,i in splits:
    sub=i[low[i]]
    n=cost(model,sub)
    orig=s+shift(s,sub,n)
    row=[title,n,*[hits(z+shift(z,sub,n),sub) for z in [s,prior,*det.values()]],sum(y[sub]&(model[sub]>=0)&(orig[sub]<0))]
    rows.append(row)
    print(row)
html+=table(['Set','FP','Original','Prior',*[names[k] for k in det],'Unique'],rows)
# Exploratory follow-up after inspecting the first results. Use only selection labels for weighting.
def standard(z):
    q=z[v[~y[v]]]
    return (z-q.mean())/q.std()
mixrows=[]
for weight in [0,.25,.5,.75,1]:
    rank=(1-weight)*standard(s)+weight*standard(det[winner]) if weight else standard(s)
    offset=shift(rank,v,15)
    u=np.where(low,np.maximum(s,rank+offset),s)
    counts=[hits(u,i[low[i]]) for _,i in splits]
    fp=[cost(u,i[low[i]]) for _,i in splits]
    mixrows.append([f'{weight:.0%}',counts[-1],counts[0],fp[0],counts[1],fp[1]])
print('blend',mixrows)
html+='<h2>Exploratory combination</h2><p>After inspecting the first results, we combined standardized original and specialist scores within the hard subset. The weights below apply to the specialist. Every cutoff allows 15 false positives on the hard selection split. Zero percent promotes the highest original scores within this subset only.</p>'
html+=table(['Weight','Selection hits','Blind hits','Blind FP','Survey hits','Survey FP'],mixrows)
html+='<h2>All six recovered blind keepers</h2><p>Original and adjusted scores. The recovered set includes fine concentric lines, broad monochrome contours and subtle dark shapes. Repetitive texture and blurred forms also trigger false positives. Open each image to inspect the archived original.</p>'
from pathlib import Path
root=out.parent/'live'
man=[json.loads((root/f'blind-direct{tag}-v2/manifest.json').read_text()) for tag in ['1750-3620','6000']]
sheet=Image.new('RGB',(960,480))
for row,(title,mask) in enumerate([('Recovered',y&low&(model>=0)),('Highest-scoring new false positives',~y&low&(model>=0)),('Hard keepers just below threshold',y&low&(model<0))]):
    ids=blind[mask[blind]]
    html+=f'<h3>{title}</h3><article>'
    for col,k in enumerate(ids[np.argsort(-model[ids])[:6]]):
        j,num=divmod(int(k)-27088,1500)
        tag=['1750-3620','6000'][j]
        path=f'live/blind-direct{tag}-v2/{man[j][num]["file"]}.webp'
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}" alt="{tag} draw {num}"></a><small>{tag} · #{num}</small><br>{expit(s[k]):.1%} → {expit(model[k]):.1%}</div>'
        if row==0:print(tag,num,expit(s[k]),expit(model[k]))
    html+='</article>'
sheet.save(out/'review.jpg')
html+='<h2>Training and selection</h2><p>Four detectors trained for 120 steps each on 597 missed keepers and 14,841 passes. Inputs use frozen TIPS and SigLIP embeddings, DINOv2, or both. Each model combines a shared linear score with one or six local scores. Six-way models gate by similarity to keeper clusters. The loss emphasizes the 300 highest-scoring passes.</p>'
html+=table(['Detector','Selection hits at 15 FP','Bias'],[[names[k],hits(z+shift(z,v,15),v),f'{shift(z,v,15):+.3f}'] for k,z in det.items()])
html+='<p>Combined · 1 won on 122 hard selection keepers. The original head had seen this selection set. Archived evaluations have been reused across studies, so these results are exploratory. <a href="keeper-hard/selection.json">Selection settings</a></p></html>'
(out.parent/'keeper-hard.html').write_text(html)
