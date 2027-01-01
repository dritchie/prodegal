from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-headpairtail'
out.mkdir(exist_ok=True)
data=np.load(out.parent/'keeper-selectreplay/inputs.npz')
for key in ['s','y','val','te','blind']:np.testing.assert_array_equal(data[key],globals()[key])
leader,later,files=[data[k] for k in ['leader','later','files']]
models={'Original':s,'Peak agree':anchor,'Experiment 165':leader}
neg=val[~y[val]]
rows=[]
cache=np.load(out.parent/'keeper-flowlift/inputs.npz')
base,flow,near=[cache[k] for k in ['base','flow','near']]
models['178']=base
ev=np.r_[val,te,blind]
bank={}
for name,file in [('SigLIP','headcut'),('TIPS','tipscut')]:
    a=np.load(out.parent/f'keeper-{file}/scores.npz')
    np.testing.assert_array_equal(a['settings'],np.arange(-1,12))
    for i,d in enumerate(a['d'].T[1:]):
        r=(d-d[val].mean())/d[val].std()
        gaps=[]
        for j in [np.arange(1500),np.arange(1500,3000)]:
            for op in ['relief treatment','symmetry']:
                m=ops[op][j]
                v=r[blind[j]]
                gaps.append(v[m].mean()-v[~m].mean())
        title=f'{name} {i}'
        bank[title]=r
        rows.append([title,*np.round(gaps,4)])
def score(v,j):
    order=j[np.argsort(-v[j])]
    err=0
    for n in [10,25,50]:
        for key in ['relief treatment','symmetry']:
            m=ops[key]
            err+=abs(m[order[:n]].mean()-m[j].mean())
    return err,keep[order[:25]].sum()
early=np.arange(1500)
late=np.arange(1500,3000)
def adjust(a,b,t):
    r=np.clip((bank[a]+bank[b])/2,-2,2)
    return base*np.exp(t*r*(base>0))
pool=[]
for a in list(bank)[:12]:
    for b in list(bank)[12:]:
        err,h=score(adjust(a,b,.15)[blind],early)
        if h>=score(base[blind],early)[1]:pool.append((err,-int(h),a,b))
_,_,a,b=min(pool)
for t in [.075,.15,.3]:
    models[f'{a} + {b} x{t}']=adjust(a,b,t)
primary=f'{a} + {b} x0.15'
rows=[]
for name,v in models.items():
    rows.append([name,*[round(float(x),3) for j in [early,late] for x in score(v[blind],j)]])
print('Scores',rows)
html=header+"""<h1>188 · Cross-encoder pairs</h1><p>Screen 144 pairs on the early archive at strength 0.15. Minimize summed absolute differences between top 10, 25 and 50 operation shares and local draw frequencies for paint and symmetry. Require at least the 178 early top 25 keeper count. Check transfer on the later archive. Multiply positive logits by exp(strength × clipped mean standardized ablation response). Simulated scores only. Reused archive, retrospective equal FP and hard hits originally below 26.9%.</p>"""+table(['Model','Early error','Hits','Late error','Hits'],rows)
sheet=Image.new('RGB',(800,320))
for row,(label,v) in enumerate([('178',base),(primary,models[primary])]):
    html+=f'<h2>{label} · top 50 false positives</h2><article>'
    top=np.argsort(-v[blind])[:50]
    for col,i in enumerate(top[~keep[top]][:5]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(base[blind[i]]):.1%} → {expit(models[primary][blind[i]]):.1%}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
for label,j in [('Review',blind),('Survey',te)]:
    metrics=[[k,*result(v,j)] for k,v in models.items()]
    print(metrics[-2])
    html+=f'<h2>{label}</h2>'+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],metrics)
for title,i in [('Early',np.arange(1500)),('Late',np.arange(1500,3000))]:
    rows=[]
    for name,z in models.items():
        top=i[np.argsort(-z[blind[i]])[:25]]
        row=[name,keep[top].sum()]
        for key in ['relief treatment','symmetry']:
            m=ops[key]
            k=i[keep[i]]
            p=expit(z[blind])
            row.extend([m[top].sum(),round(100*(p[k[m[k]]].mean()-p[k[~m[k]]].mean()),2)])
        rows.append(row)
    print(title,rows)
    html+=f'<h2>{title} archive</h2><p>Top counts are out of 25. Gaps are mean score differences in percentage points within human keepers.</p>'+table(['Model','Hits','Paint','Gap','Symmetry','Gap'],rows)
(out.parent/(out.name+'.html')).write_text(html+'</html>')
attach(out,models,primary)
