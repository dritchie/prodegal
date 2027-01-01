"""Run locally in online/ after keeper_gain.sh."""
from keeper_survey import np,expit,out,a,tr,te,y,s,cost,shift,m
def choices(j):return ['none']+[k for k in a if k.startswith(str(j))]
a['none']=0
best={}
for t in choices(0):
    for g in choices(1):
        z=s+a[t]+a[g]
        for mode,n in [('Raw',None),('Matched',cost(s,tr)),('Double',2*cost(s,tr))]:
            b=0 if n is None else shift(z,tr,n)
            score=(np.sum((z[tr]+b>=0)&y[tr]),-cost(z+b,tr))
            if mode not in best or score>best[mode][0]:best[mode]=(score,t,g,b,z+b)
for mode,(_,t,g,b,z) in best.items():
    print(mode,t,g,b)
    for i in [tr,te,np.arange(len(y)-3000,len(y))]:
        p=i[y[i]]
        print(len(p),sum(s[p]>=0),cost(s,i),sum(z[p]>=0),cost(z,i),sum(s[p]+shift(s,i,cost(z,i))>=0))
html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Keeper coverage</title>
<style>body{margin:5vw auto;padding:0 4%;max-width:960px;background:#15191b;color:#ede9e1;font:16px/1.55 system-ui}h1{font:48px Georgia;margin:12px 0}h2{margin-top:40px}small,a{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042}td:first-child,th:first-child{text-align:left}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}img{width:100%;display:block}p{max-width:78ch}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; TIPS + SigLIP</small><h1>Who crosses 50%?</h1>
<p>The strongest unadjusted edit recovers many keepers. A bias shift alone matches its blind coverage at the same false-positive count. The smaller edit’s two extra survey hits do not carry over to blind reviews.</p>
<p>Each row uses a fixed model selected on 21,725 training examples. Matched and Double add a bias to target the original or twice the original training false positives. The last column is a retrospective control using the original ranking at each row’s observed false-positive count. It uses evaluation labels and is for comparison only.</p>"""
for title,i in [('Survey holdout',te),('Blind reviews combined',np.arange(len(y)-3000,len(y))),('Blind · 1750–3620',np.arange(len(y)-3000,len(y)-1500)),('Blind · 6000',np.arange(len(y)-1500,len(y))),('Training',tr)]:
    p=i[y[i]]
    html+=f'<h2>{title}</h2>{len(p):,} keepers · {len(i)-len(p):,} passes<section><table><tr><th>Model<th>Hits<th>Recovered<th>Lost<th>False positives<th>Precision<th>Bias-only hits</tr>'
    for name,z in [('Original',s)]+[(k,v[-1]) for k,v in best.items()]:
        hit=z[p]>=0
        fp=cost(z,i)
        html+=f'<tr><td>{name}<td>{hit.sum()}<td>{sum(hit&(s[p]<0))}<td>{sum(~hit&(s[p]>=0))}<td>{fp}<td>{hit.sum()/(hit.sum()+fp):.1%}<td>{sum(s[p]+shift(s,i,fp)>=0)}</tr>'
    html+='</table></section>'
html+='<h2>Blind 6000 · Raw edit</h2><p>Largest probability changes in each group, shown with original and edited scores. These are archived judgments.</p>'
z=best['Raw'][-1]
from PIL import Image
sheet=Image.new('RGB',(800,480))
for row,(title,mask) in enumerate([('Recovered keepers',y&(s<0)&(z>=0)),('New false positives',~y&(s<0)&(z>=0)),('Keepers still missed',y&(s<0)&(z<0))]):
    html+=f'<h3>{title}</h3><article>'
    ids=np.where(mask[-1500:])[0]-1500
    for col,k in enumerate(ids[np.argsort(-abs(expit(z[ids])-expit(s[ids])))[:5]]):
        path=f'live/blind-direct6000-v2/{m[k]["file"]}.webp'
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}" alt="Draw {k+1500}"></a>#{k+1500} · {expit(s[k]):.1%} → {expit(z[k]):.1%}</div>'
    html+='</article>'
sheet.save(out/'inspection.jpg')
html+='<h2>Reproduce the edits</h2><p>Natural joint linear head, frozen center and intermediate taps. Multiply both weight and bias of TIPS norm and SigLIP post_layernorm by the respective channel vectors, then pool and normalize as usual. Add the indicated scalar to the logit. Each encoder has 20 gain choices plus identity. The 441 pairs maximize training hits with ties broken by fewer false positives. Scores are sigmoid outputs and have no calibration guarantee.</p>'
for name,(_,t,g,b,z) in best.items():
    gains=[np.ones(768) if k=='none' else a['gain_'+k] for k in [t,g]]
    np.savez(out/f'{name}.npz',tips=gains[0],siglip=gains[1],bias=b)
    html+=f'<p><a href="keeper-gain/{name}.npz">{name} vectors</a> · {t} / {g} · bias {b:+.4f}</p>'
(out.parent/'keeper-gain.html').write_text(html)
