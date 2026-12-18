from assess_agents import *
out=Path('models122')
d=read(out/'results.json')
cv=read(out/'duration.json')
def table(head,rows):
    return '<div><table><tr>'+''.join('<th>'+s for s in head.split('|'))+''.join('<tr>'+''.join('<td>'+str(x) for x in row) for row in rows)+'</table></div>'
def pc(x):return f'{100*x:.1f}%'
s="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>SigLIP · 122 groups</title>
<style>body{background:#1a1b1d;color:#eeeae4;max-width:930px;margin:4vw auto;padding:0 16px;font:16px/1.55 system-ui}a{color:#91dfd0}h1,h2{font:42px Georgia}h2{font-size:29px;margin-top:40px}p{color:#cbcacf;max-width:790px}div{overflow:auto}table{width:100%;text-align:right;white-space:nowrap;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}td,th{padding:8px;border-bottom:1px solid #444}td:first-child,th:first-child{text-align:left}section{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;text-align:center;font-size:14px}img{width:100%;display:block}small{display:block;color:#abc}b{color:#93e1ce}svg{width:100%;max-width:730px}</style>
<a href="five.html">Study 05 results</a> · <a href="selection/">Earlier simulation</a> · <a href="/">Gallery</a>
<h1>What changed after 122 rankings?</h1>
<p>The linear head improved on both held-out samples. It got 11 more pairs right across 35 ranked groups, with the same number of exact favorites. Each group supplies five related comparisons. The sample is too small to declare an architecture winner.</p>
<h2>Held-out rankings and rejections</h2>
<p>Earlier studies supply 80 pairs and Study 05 supplies 95. AUC measures how often the highest-scoring image in a ranked group outscores the highest in an all-rejected group, across 35 ranked and 20 rejected groups. Ranking a set does not guarantee any image was worth keeping.</p>"""
d['result']['Nonlinear 122 · 30 steps']=read(out/'early.json')
s+=table('Head · training groups|Earlier|Study 05|Combined|Best / 35|Worst / 35|AUC',[[k,*x['pairs'],pc(sum(x['pairs'])/175),x['best'],x['worst'],f"{x['auc']:.3f}"] for k,x in d['result'].items()])
s+='<p>The separate logistic head contrasts 122 winners with all 132 images from 33 rejected training sets, with balanced class weights. Weak and strong blends add 0.25 and 1 times its score after matching training score standard deviations. Ties do not provide negative labels.</p><h2>Learning curves</h2><p>12 nested random subsets at each size from the same 122 groups. All runs use the same 175 held-out pairs. These subsets differ from the historical 85-group fit. The final point uses every training group.</p>'
curve={int(n):np.mean(v,0) for n,v in d['curve'].items()}
s+='<svg viewBox="0 0 650 236" role="img" aria-label="Pair accuracy by group count"><g fill="#ccc" font-size="13">'
for i in range(60,81,5):
    y=198-(i-60)*8
    s+=f'<text x="4" y="{y+4}">{i}%</text><path d="M45 {y}H635" stroke="#444"/>'
for n in curve:s+=f'<text text-anchor="middle" x="{5+n*5}" y="220">{n}</text>'
for j,(color,label) in enumerate([('#91dfd0','Linear'),('#f6b27c','Nonlinear')]):
    pts=' '.join(f'{5+n*5},{198-(a[j]*100-60)*8}' for n,a in curve.items())
    s+=f'<polyline points="{pts}" stroke="{color}" fill="none" stroke-width="3"/><text x="{55+j*95}" y="19" fill="{color}">{label}</text>'
s+='</g></svg>'+table('Groups|Linear|Nonlinear',[[n,*map(pc,a)] for n,a in curve.items()])
s+='<h2>When to stop the nonlinear fit</h2><p>Three repetitions of five-fold cross-validation on the training groups alone. Validation loss reaches its lowest tested value at 30 steps. That fit did worse on the independent test rankings. The linear fit converged with a gradient norm below 0.00001.</p>'
s+=table('Steps|Training loss|Validation loss|Validation accuracy',[[k,f'{a:.3f}',f'{v:.3f}',pc(h)] for k,(h,v,a) in list(cv.items())[:-1]])
s+='<h2>Can judges reproduce your choices?</h2><p>Six independent judgments per group across three prompts and two image orders. Each pass used a fresh judge on the same 40 held-out groups. Pairwise ties earn half credit, with a forced best and worst even on abstentions. Raw counts use 19 ranked groups and 14 rejections. Order and judge variation are confounded.</p>'
s+=table('Prompt|Order|Pairs|Best|Best was last|Rejections found|False alarms',[[n,'Initial' if i<3 else 'Shuffled',pc(h/95),b,w,t,f] for i,(n,h,b,w,t,f) in enumerate(assess)])
s+='<p>The original prompt and detailed rubric used 20 mixed examples. The detailed rubric asks judges to check organization, negative space, variation and artifacts before rewarding contrast or intricacy. Same-style prompting used 12 examples per style. These exploratory results reuse the earlier test groups.</p><h2>Where the judges split</h2><p>All 19 ranked groups, starting with the fewest matches to your favorite. Counts include forced choices.</p>'
for j,g in sorted(enumerate(sets),key=lambda t:sum(c[0]==str(t[1]['order'].index(2)+1) for c in codes[:,t[0]]) if t[1]['order'] else 10):
    if not g['order']:continue
    s+=f'<h3 id="g{g["i"]}">Group {g["i"]}</h3><section>'
    for i,k in enumerate(g['images']):
        label=['Your last','Middle','<b>Your best</b>'][g['order'][i]]
        s+=f'<span><img src="{k}.webp" alt="Artwork {i+1}">{label}<small>{sum(int(c[0])==i+1 for c in codes[:,j])} best · {sum(int(c[1])==i+1 for c in codes[:,j])} last</small></span>'
    s+='</section>'
(root/'learning.html').write_text(s)
