"""Evaluate preference embeddings and inspect training neighbors on archived blind draws."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,json,labs
from pathlib import Path
from PIL import Image
from scipy.stats import rankdata
import io,zipfile
out=out.parent/'keeper-embedding'
a=dict(np.load(out/'scores.npz'))
ev=a['ev']
val=np.load('balanced/fits/linear-False.npz')['valid']
train=np.setdiff1d(tr,val)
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
keys={'bce':'Classifier','class':'Vote contrast','local':'Local contrast'}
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
# Primary contrastive candidate chosen only on hard selection hits.
winner=max(['class','local'],key=lambda k:(hits(second[keys[k]],v),hits(models[keys[k]],val)))
print('Selected',winner)
settings['winner']=winner
(out/'settings.json').write_text(json.dumps(settings,indent=2))
prev=np.load(out.parent/'keeper-hard/scores.npz')
assert np.array_equal(ev,prev['ev'])
pooled=full(prev['pooled'])
second={'Prior detector':np.where(hard,np.maximum(s,pooled+shift(pooled,v,15)),s),**second}
splits=[('Blind reviews',blind),('Survey holdout',te),('Blind 1750–3620',blind[:1500]),('Blind 6000',blind[1500:]),('Selection',val)]
low=dict(np.load(out/'low.npz'))
np.testing.assert_array_equal(low['ev'],ev)
for k,name in [('bce','Hard classifier'),('preserve','Hard local + geometry')]:
    z=full(low[k].mean(0).astype(float))
    c=shift(z,v,15)
    second[name]=np.where(hard,np.maximum(s,z+c),s)
    settings['hard_'+k]=dict(rescue_bias=c)
    a['hard_'+k+'_nn']=low[k+'_nn']
(out/'settings.json').write_text(json.dumps(settings,indent=2))
def result(z,i):
    p=i[y[i]]
    fp=cost(z,i)
    return [hits(z,i),hits(z,i[hard[i]]),int(sum((s[p]>=0)&(z[p]<0))),fp,hits(s+shift(s,i,fp),i),hits(z+shift(z,i,cost(s,i)),i),f'{auc(z,i):.4f}']
for title,i in splits:
    print(title)
    for name,z in models.items():print(name,*result(z,i))
    for name,z in second.items():print('Rescue',name,*result(z,i)[:5])
def neighbors(k):
    nn=a['frozen' if k=='frozen' else k+'_nn']
    assert np.isin(nn,train).all()
    ids=np.zeros((len(y),10),int)
    ids[ev]=nn
    return ids
banks={k:neighbors(k) for k in ['frozen',*keys,'hard_bce','hard_preserve']}
for k,nn in banks.items():
    print(k,'neighbor yield',[(round(y[nn[i[y[i]&hard[i]]]].mean(),3),round(y[nn[i[~y[i]&hard[i]]]].mean(),3),len(np.unique(nn[i,0]))) for _,i in splits[:2]])
def table(headers,rows):
    return '<section><table><thead><tr>'+''.join(f'<th>{h}</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{v}</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table></section>'
html="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Preference embeddings</title>
<style>body{margin:4vw auto;padding:0 4%;max-width:1060px;background:#14181b;color:#eeeae4;font:16px/1.55 system-ui}h1{font:clamp(32px,5vw,58px) Georgia;margin:14px 0}h2{margin-top:40px}small,a,summary{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042;white-space:nowrap}td:first-child,th:first-child{text-align:left}tr:hover{background:#253337}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}img{width:100%;display:block}p{max-width:84ch}summary{cursor:pointer;padding:12px 0}details{border-bottom:1px solid #384042}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-hard.html">PREVIOUS DETECTORS</a></small>
<h1>Learning a visual preference space</h1>
<p><b>The survey gain did not transfer.</b> Vote contrast recovered 10 hard survey keepers and no hard blind keepers. The follow-up trained on hard images recovered one blind keeper. The previous detector recovered six, with more false positives. At the same 27 additional blind false positives, the best new embeddings recovered three. The midpoint threshold convention can move a keeper across the cutoff without changing the number of false positives.</p>
<p>Hard images started below 26.9% under the original model. The full split contained 18,129 training images and 3,596 selection examples. The original head had seen both. We reused archived evaluations, so these results are exploratory. The displayed percentages are sigmoid scores, with thresholds set on the selection split.</p>
<h2>Giving hard images a second chance</h2><p>Every model can promote images below 26.9% without removing prior acceptances. Each cutoff allows 15 extra false positives on the selection set. The two right columns show hard hits after matching each detector to the prior detector’s observed extra false-positive count within the hard subset, using evaluation labels.</p>"""
rows=[]
for name,z in second.items():
    row=[name,hits(z,v)]
    eq=[]
    for i in [blind,te]:
        h=i[hard[i]]
        row.extend([hits(z,h),cost(z,h)])
        # Use untruncated detector scores, before taking max with baseline.
        if name=='Prior detector':u=pooled
        elif name in keys.values():u=raw[next(k for k in keys if keys[k]==name)]
        else:u=full(low['bce' if name=='Hard classifier' else 'preserve'].mean(0))
        eq.append(hits(u+shift(u,h,cost(second['Prior detector'],h)),h))
    rows.append(row+eq)
print('Matched hard subset',rows)
html+=table(['Detector','Selection hits','Blind / 100','Extra FP','Survey / 180','Extra FP','Blind at 27 FP','Survey at 12 FP'],rows)
html+='<h2>Replacing the original ranking</h2><p>The three new classifiers use intercepts set to 45 selection false positives. Lost counts prior keeper acceptances that fall below 50%. Bias only uses the original ranking at the row’s false-positive count. Equal FP uses each row’s ranking at the original false-positive count. Both controls are retrospective.</p>'
for title,i in splits:
    html+=f'<details {"open" if title in ["Blind reviews","Survey holdout"] else ""}><summary>{title} · {y[i].sum()} keepers</summary>'+table(['Model','Hits','Hard hits','Lost','FP','Bias only','Equal FP','AUC'],[[name,*result(z,i)] for name,z in models.items()])+'</details>'
html+='<h2>Who are the nearest neighbors?</h2><p>Fraction of the ten most similar training images marked keeper, by query type. A low rate among passes can help distinguish votes. A high neighbor rate alone does not establish visual quality.</p>'
titles={'frozen':'Frozen',**keys,'hard_bce':'Hard classifier','hard_preserve':'Hard local + geometry'}
html+=table(['Embedding','Blind hard keepers','Blind hard passes','Survey hard keepers','Survey hard passes'],[[titles[k],*[f'{y[nn[i[hard[i]&(y[i]==yes)]]].mean():.1%}' for i in [blind,te] for yes in [True,False]]] for k,nn in banks.items()])
man=[json.loads((out.parent/f'live/blind-direct{tag}-v2/manifest.json').read_text()) for tag in ['1750-3620','6000']]
def asset(k):
    if k>=27088:
        j,num=divmod(int(k)-27088,1500)
        tag=['1750-3620','6000'][j]
        return f'live/blind-direct{tag}-v2/{man[j][num]["file"]}.webp'
    for f,l in zip(['grammar_bench','grammar_active','grammar_active2','grammar_active3'],labs):
        if k<len(l['ids']):
            dest=out/f'{f}-{k}.jpg'
            if not dest.exists():
                with zipfile.ZipFile(Path(f)/f'{k//256:03}.zip') as z:
                    Image.open(io.BytesIO(z.read('448/'+str(l['ids'][k])))).convert('RGB').save(dest,quality=93)
            return str(dest.relative_to(out.parent))
        k-=len(l['ids'])
    raise ValueError(k)
follow=second['Hard local + geometry']
h=blind[hard[blind]]
queries=[h[y[h]][follow[h[y[h]]].argmax()],h[~y[h]][follow[h[~y[h]]].argmax()],h[y[h]][raw['class'][h[y[h]]].argmax()]]
sheet=Image.new('RGB',(840,120*len(queries)*3))
html+='<h2>Blind examples</h2><p>Left to right, the query followed by six training neighbors. Each row shows a different representation. The recovered radial image has clear symmetry in many neighbors. Repeating texture also links the green false positive to other images. For the purple query the vote embedding retrieves mostly brown and teal patterns, losing the close color match of the frozen features. Open an image for the underlying review asset.</p>'
for j,(k,heading) in enumerate(zip(queries,['Highest hard keeper · hard local','Highest false positive · hard local','Highest hard keeper · vote contrast'])):
    score=raw['class'][k]+settings['class']['rescue_bias'] if j==2 else follow[k]
    html+=f'<h3>{heading}</h3><p>Original {expit(s[k]):.1%} · adjusted {expit(score):.1%}</p>'
    for r,kind in enumerate(['frozen','class','hard_preserve']):
        html+=f'<small>{titles[kind]}</small><article style="grid-template-columns:repeat(7,1fr);gap:5px">'
        for col,n in enumerate([k,*banks[kind][k,:6]]):
            path=asset(n)
            label='Query' if col==0 else 'Keeper' if y[n] else 'Pass'
            html+=f'<div><a href="{path}"><img src="{path}" alt="{label}"></a><small>{label}</small></div>'
            sheet.paste(Image.open(out.parent/path).resize((120,120)),(120*col,(3*j+r)*120))
        html+='</article>'
sheet.save(out/'review.jpg')
html+='''<h2>Training details</h2>
<p>All models use frozen features from five layers each of TIPS and SigLIP, plus DINOv2. Each view is centered, normalized and projected into 48 channels. A nonlinear network combines them into a 64-dimensional unit vector with a linear keeper head. Three seeds per version run for 320 updates. Scores and cosine similarities are averaged across seeds.</p>
<p>Classifier uses binary cross-entropy. Vote contrast also pulls together features from images with matching votes. Local contrast weights matching votes by frozen visual similarity. Two dropout views per image provide variation. Vote contrast won the primary comparison between contrastive variants on hard selection hits by 6 to 5. The follow-up trained only on 597 hard keepers and 14,841 hard passes, comparing classification alone with local contrast plus a pairwise cosine preservation penalty. Neighbors always come from the full construction set.</p>
<a href="keeper-embedding/settings.json">Selection offsets</a></html>'''
(out.parent/'keeper-embedding.html').write_text(html)
