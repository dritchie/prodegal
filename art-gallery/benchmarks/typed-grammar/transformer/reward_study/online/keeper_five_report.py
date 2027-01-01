"""Generate the local five-way keeper benchmark from verified compact deltas."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,m
from scipy.stats import rankdata
from keeper_five_curve import curves,paired
from PIL import Image
import json
out=out.parent/'keeper-five'
data=dict(np.load(out/'scores.npz'))
for k in ['keeper-five','keeper-five-light']:np.testing.assert_allclose(data[k],s,atol=.0003)
val=np.load('balanced/fits/linear-False.npz')['valid']
blind=np.arange(27088,30088)
ev=np.r_[val,te,blind]
assert len(ev)==len(np.unique(ev))==11959
multi=np.load(out.parent/'keeper-multirank/scores.npz')
def hits(z,i):return int(np.sum((z[i]>=0)&y[i]))
def choose(k):
    u=s+multi['d'][:,k]
    return hits(u,val),-cost(u,val)
best=max(range(36),key=choose)
assert np.allclose(multi['settings'][best,1:],[12,0,0,.15])
scores={'Original':s,'12 directions':s+multi['d'][:,best]}
labels=dict(joint='Joint LoRA',concept='Concepts',attention='Attention',evolution='Evolution',experts='Specialists')
for key,label in labels.items():
    if key in data:
        z=s.copy()
        z[ev]+=data[key]
        scores[label]=z
def auc(z,i):
    n=y[i].sum()
    return (rankdata(z[i])[y[i]].sum()-n*(n+1)/2)/(n*(len(i)-n))
def budget(z,i,n):return hits(z+shift(z,i,n),i)
def table(headers,rows):
    return '<section><table><thead><tr>'+''.join(f'<th>{h}</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{v}</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table></section>'
def raw(z,i):
    p=i[y[i]]
    hit=z[p]>=0
    fp=cost(z,i)
    return [sum(hit),sum(hit&(s[p]<0)),sum(~hit&(s[p]>=0)),fp,f'{sum(hit)/(sum(hit)+fp):.1%}',budget(s,i,fp),f'{auc(z,i):.4f}']
html="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Five keeper experiments</title>
<style>body{margin:4vw auto;padding:0 4%;max-width:1080px;background:#14181b;color:#eeeae4;font:16px/1.55 system-ui}h1{font:clamp(34px,5vw,58px) Georgia;margin:14px 0}h2{margin-top:40px}small,a,summary{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042;white-space:nowrap}td:first-child,th:first-child{text-align:left}tr:hover{background:#253337}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}img{width:100%;display:block}p{max-width:84ch}summary{cursor:pointer;padding:12px 0}details{border-bottom:1px solid #384042}nav{display:flex;gap:20px;flex-wrap:wrap}svg{width:100%;max-width:820px}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-multirank.html">12-DIRECTION BASELINE</a></small><h1>Five ways to recover keepers</h1>
<nav><a href="#threshold">50% threshold</a><a href="#budget">Equal cost</a><a href="#images">Image review</a><a href="#method">Methods</a></nav>
<p><b>Attention found the most blind keepers at 50%.</b> It found 195 of 350, up from 169, while false positives rose from 187 to 274. At the original 187 false positives, all five experiments found fewer keepers than the original. None recovered a blind keeper whose original score was below 27%.</p>
<p>Joint LoRA recovered 17 keepers and lost none. Its 186 hits beat a bias shift by four at 235 false positives. Specialists show a possible advantage at stricter cutoffs. The paired intervals below include zero.</p>
<p>We used 18,129 training images for the new experiments and 3,596 for selecting intercepts. The frozen joint linear head had seen both sets. The survey holdout and archived blind reviews have been reused in earlier experiments. Treat these comparisons as exploratory.</p>
<h2 id="threshold">At the 50% threshold</h2><p>Scores include each model’s own intercept. Recovered and lost refer to human keepers crossing 50% relative to the original. FP counts rejected images above threshold. Bias-only hits use the original ranking at the same observed FP count. This retrospective comparison uses evaluation labels. Sigmoid outputs are not calibrated probabilities.</p>"""
splits=[('Blind reviews',blind),('Survey holdout',te),('Blind · 1750–3620',blind[:1500]),('Blind · 6000',blind[1500:]),('Selection',val)]
html+=curves(scores,y,splits)
html+='<h3>Specialists at stricter thresholds</h3><p>This follow-up uses roughly half the original false positives. Intervals are 95% paired image bootstrap ranges for extra hits, with thresholds recalculated for each of 2,000 resamples. Related images may make these ranges too narrow. The budget was examined after seeing results.</p>'
checks=[]
for title,i in splits:
    n=round(cost(s,i)*.5)
    lo,hi=paired(scores,y,i,n)
    checks.append([title,n,budget(s,i,n),budget(scores['Specialists'],i,n),f'{lo:+d} to {hi:+d}'])
print(checks)
html+=table(['Set','FP','Original','Specialists','Δ interval'],checks)
html+='<h2>Native model results</h2>'
for title,i in splits:
    rows=[[name,*raw(z,i)] for name,z in scores.items()]
    if title in ['Blind reviews','Survey holdout','Selection']:
        print(title)
        for row in rows:print(*row)
    html+=f'<details {"open" if title in ["Blind reviews","Survey holdout"] else ""}><summary>{title} · {y[i].sum()} keepers and {sum(~y[i])} passes</summary>'+table(['Model','Hits','Recovered','Lost','FP','Precision','Bias-only hits','AUC'],rows)+'</details>'
html+='<h2 id="budget">Equal false-positive counts</h2><p>These comparisons adjust each threshold retrospectively. The original counts were 187 on blind reviews and 45 on the survey. A separate control below freezes thresholds before evaluation.</p>'
for title,i in splits[:2]:
    ns=[round(cost(s,i)*r) for r in [.5,1,1.25,1.5,2,3]]
    rows=[[name,*[budget(z,i,n) for n in ns]] for name,z in scores.items()]
    print(title,'matched',rows)
    html+=f'<h3>{title} · keepers found</h3>'+table(['Model']+[f'{n} FP' for n in ns],rows)
html+='<h2>Frozen bias shifts</h2><p>For each ranking, choose the intercept that allows 22, 45 or 90 false positives on the selection set, then apply it unchanged. Original with a shifted intercept is the bias-only control.</p>'
for n in [22,45,90]:
    rows=[]
    for name,z in scores.items():
        b=shift(z,val,n)
        u=z+b
        rows.append([name,f'{b:+.3f}',hits(u,val),hits(u,blind),cost(u,blind),hits(u,te),cost(u,te)])
    print(n,rows)
    html+=f'<h3>{n} selection false positives</h3>'+table(['Model','Shift','Selection hits','Blind hits','Blind FP','Survey hits','Survey FP'],rows)
html+='<h2>Where confidence moved</h2><p>Blind reviews split by the original probability. A hit is a keeper at or above 50% under the listed model. Strong keepers started above 73% (logit ≥ 1). Lowered counts any drop in this group.</p>'
p=blind[y[blind]]
low=p[s[p]<-1]
near=p[(s[p]>=-1)&(s[p]<0)]
strong=p[s[p]>=1]
counts=[]
for name,z in scores.items():
    counts.append([name,hits(z,low),hits(z,near),sum(z[strong]<s[strong]),sum(z[strong]<0),f'{100*np.median(expit(z[low])-expit(s[low])):+.1f}'])
print('Confidence',counts)
html+=table(['Model',f'Low hits / {len(low)}',f'Near hits / {len(near)}',f'Lowered / {len(strong)}','Strong lost','Low median Δ (pp)'],counts)
html+='<p>Low means below 27% (logit &lt; −1). Near means from that boundary up to 50%. The median change is in percentage points.</p>'
html+='<h2>Blind coverage by visual group</h2><p>Six groups from the prior frozen SigLIP clustering. Counts use native 50% thresholds.</p>'
group=multi['g6']
rows=[]
for j in range(6):
    i=blind[(group[blind]==j)&y[blind]]
    rows.append([j+1,len(i),*[hits(z,i) for z in scores.values()]])
html+=table(['Group','Keepers',*scores],rows)
print('groups',rows)
html+='<h2 id="images">Blind 6000 · image review</h2><p>Largest absolute probability changes in each category. Open an image to inspect the archived original. The same image can appear under several models. Joint LoRA promotes rhythmically repeated contours among both keepers and rejected images. Among these extremes, attention recovers some sharply defined geometric shapes and also promotes dense linework without a clear focal point. Specialist gains and false positives both include rough repeating textures. Several sparse contour compositions lose confidence. These examples do not estimate style frequencies.</p>'
for key,name in labels.items():
    if name not in scores:continue
    z=scores[name]
    sheet=Image.new('RGB',(640,480))
    html+=f'<details><summary>{name}</summary>'
    for r,(title,mask) in enumerate([('Recovered keepers',y&(s<0)&(z>=0)),('New false positives',~y&(s<0)&(z>=0)),('Keepers losing confidence',y&(s>z))]):
        ids=np.where(mask[-1500:])[0]-1500
        html+=f'<h3>{title} · {len(ids)}</h3><article>'
        for c,k in enumerate(ids[np.argsort(-abs(expit(z[ids])-expit(s[ids])))[:4]]):
            path=f'live/blind-direct6000-v2/{m[k]["file"]}.webp'
            sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*c,160*r))
            html+=f'<div><a href="{path}"><img src="{path}" alt="Draw {k+1500}"></a>#{k+1500} · {expit(s[k]):.1%} → {expit(z[k]):.1%}</div>'
        html+='</article>'
    sheet.save(out/(key+'.jpg'))
    html+='</details>'
html+='''<h2 id="method">Methods</h2>
<p>Gradient runs reward positive scores crossing zero with a smooth sigmoid and penalize soft false positives. They also use a small binary cross-entropy term and a penalty on squared logit changes. The false-positive penalty is soft. Only the evolutionary run imposes a training count directly.</p>
<p><b>Joint LoRA.</b> Rank-four updates to attention output and MLP output projections in blocks 10 and 12 of TIPS and SigLIP. <b>Attention.</b> Rank-four updates only to query and key projections in SigLIP blocks 6 and 9. Each pilot uses 160 batches of four keepers and eight passes sampled with replacement. Evaluation uses merged weights.</p>
<p><b>Concepts.</b> Twelve directions in frozen image embeddings derived from measured properties. A small nonlinear head adjusts the baseline score. Listed correlations are on construction data and do not demonstrate causation.</p>'''
html+=table(['Measured property','Correlation'],[[k,f'{v:.3f}'] for k,v in zip(['Brightness','Contrast','Color spread','Red vs blue','Edge strength','Edge concentration','Low-detail area','Coarse contrast ratio','Horizontal asymmetry','Vertical asymmetry','32-pixel shift difference','Edge orientation'],data['alignment'])])
html+='''<p><b>Evolution.</b> Search eight coefficients for channel gains on both encoders’ final normalization weights and biases. Each of 65 generations retains eight of 64 candidates using discrete keeper hits at the original training FP count. A training-derived bias is included.</p>
<p><b>Specialists.</b> Six detectors learn separate keeper clusters with an auxiliary classification loss. A learned gate combines their logit adjustments from cosine similarities to the cluster centers. The specialist and concept runs each take 100 full-batch steps.</p></html>'''
(out.parent/'keeper-five.html').write_text(html)
