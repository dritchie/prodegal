from rejection6 import *
out=Path('models163')
pred=np.load(out/'predictions.npz')
results=read(out/'results.json')
cv=read(out/'cv.json')
boot=np.random.default_rng(412).integers(len(held),size=(20000,len(held)))
def interval(k):
    diff=metrics(held,pred[k])[:,0]-metrics(held,pred[k.split('-')[0]+'-BT-0'])[:,0]
    return ' to '.join(f'{x*100:+.1f}' for x in np.percentile(diff[boot].mean(1),[2.5,97.5]))
def table(head,rows):
    return '<div><table><tr>'+''.join('<th>'+s for s in head.split('|'))+''.join('<tr>'+''.join('<td>'+str(x) for x in row) for row in rows)+'</table></div>'
def pc(x):return f'{100*x:.1f}%'
s="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Study 06 · Learning from rejections</title>
<style>body{background:#1a1b1d;color:#eeeae4;max-width:1050px;margin:4vw auto;padding:0 16px;font:16px/1.55 system-ui}a{color:#91dfd0}h1,h2{font:42px Georgia}h2{font-size:29px;margin-top:40px}p{color:#cbcacf;max-width:820px}div{overflow:auto}table{width:100%;text-align:right;white-space:nowrap;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}td,th{padding:8px;border-bottom:1px solid #444}td:first-child,th:first-child{text-align:left}section{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;font-size:14px}img{width:100%;display:block}small{display:block;color:#abc}b{color:#93e1ce}summary{cursor:pointer}</style>
<a href="encoders.html">Earlier encoder benchmark</a> · <a href="learning.html">Learning curves</a> · <a href="/">Gallery</a>
<h1>Learning from rejected sets</h1>
<p>Study 06 · 135 distinct sets and 15 repeats. You ranked 62, rejected 55 and called 18 equally appealing. The comparisons below exclude repeats and keep ties separate from rejections.</p>"""
for field,names in [('kind',dict(control='Random',tail='High scores',conflict='Disagreements')),('style',dict(enumerate(['Sculptural','Painterly','Illustrative','Graphic','Atmospheric'])))]:
    rows=[]
    for k,label in names.items():
        c=Counter(v['reason'] for v in first.values() if v[field]==k)
        rows.append([label,c[None],c['equal'],c['reject'],pc(c['reject']/sum(c.values()))])
    s+=table(field.title()+'|Ranked|Equal|Rejected|Rejection rate',rows)
s+='<h2>Frozen predictions</h2><p>These scores predate the votes. The reserved split contains 21 ranked, 18 rejected and 6 equal sets. The last column uses all 62 new rankings. AUC is the chance a ranked set’s highest predicted score beats a rejected set’s highest score.</p>'
s+=table('Encoder and features|Pairs / 105|Best / 21|Worst / 21|AUC|All ranked',[[k,pc(p/105),b,w,round(a,3),pc(t/310)] for k,(p,b,w,a,t) in scores.items()])
s+='<h2>After retraining</h2><p>163 ranked and 70 rejected training groups. The pooled test contains 56 ranked and 38 rejected groups. CV averages three repetitions of five-fold validation on training groups. Intervals show differences in pooled ranking accuracy from each encoder’s own baseline, in percentage points, resampling whole test groups 20,000 times.</p><p>All pairs puts every image in a ranked group above every rejected image within style. Winners uses only the preferred image as a positive. Binary uses a shared reward and separate style thresholds, with winners as weak positives and rejected images as negatives. Set uses a smooth maximum over the four rewards to predict ranked versus rejected. Thresholds are excluded from the final score. Weights multiply the mean auxiliary loss relative to the mean ranking loss.</p>'
for model in ['TIPS','SigLIP']:
    rows=[]
    for k,(h,sixh) in results.items():
        name,mode,w=k.split('-')
        if name!=model:continue
        rows.append([dict(BT='Ranking only',all='All pairs',winner='Winners',binary='Binary',set='Set')[mode],w,pc(cv[k][0]),round(cv[k][1],3),round(h[0]*280),pc(h[0]),interval(k) if mode!='BT' else '—',round(h[1],3),round(h[2],3)])
    s+='<h3>'+model+'</h3>'+table('Loss|Weight|CV rank|CV AUC|Pairs / 280|Rank|95% change|AUC|Same-style AUC',rows)
def show(r,y,title):
    global s
    vals=y[indices([r])[0]]
    ranks=(-vals).argsort().argsort()+1
    s+=f'<article id="g{r["group"]}"><h3>Group {r["group"]} · {title}</h3><section>'
    for i,k in enumerate(r['images']):
        mark=r['reason'] or ('<b>Your best</b>' if k==r['best'] else 'Your last' if k==r['worst'] else 'Middle')
        s+=f'<span><img alt="Artwork {i+1}" src="{k}.webp">{mark}<small>TIPS #{ranks[i]}</small></span>'
    s+='</section></article>'
s+='<h2>Rejected despite high scores</h2><p>All 18 held-out rejections in descending order of their highest TIPS score, using the new ranking-only fit.</p>'
y=pred['TIPS-BT-0']
for r in sorted(ne6,key=lambda r:-y[indices([r])[0]].max()):show(r,y,'Rejected')
s+='<h2>Repeat consistency</h2><p>Six sets ranked twice. All six favorites and five least favorites matched. Two sets were rejected twice. The other seven changed response category. The second response below is aligned to the original image positions.</p>'
def label(v,r):
    return v['reason'] or 'Best %d · last %d'%tuple(r['images'].index(v[k])+1 for k in ['best','worst'])
for u,v in repeat:show(u,y,'Repeat '+str(v['group'])+' · '+label(v,u))
(root/'six-results.html').write_text(s)
print(interval('TIPS-binary-0.1'),interval('TIPS-set-0.1'))
