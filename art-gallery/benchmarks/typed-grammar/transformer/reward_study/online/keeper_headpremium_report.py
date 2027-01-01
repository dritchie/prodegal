from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-headpremium'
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
html=header+"""<h1>187 · Attention head sensitivity</h1><p>Compare standardized logit changes from cached single-head removals. Pick the largest negative paint difference on the first 1,500 draws, then check the next 1,500. Negative means removal lowers scores more for images with the operation. Reweight positive logits of 178 by exp(strength × clipped standardized change). This simulates a scoring adjustment, not a joint encoder edit. Archive labels reused. Equal FP retrospective. Hard hits originally below 26.9%.</p>"""+table(['Head','Early paint','Early symmetry','Late paint','Late symmetry'],rows)
best=min(rows,key=lambda a:a[1])
print('Choice',best)
for strength in [.05,.1,.2]:
    z=base.copy()
    z[z>0]*=np.exp(strength*np.clip(bank[best[0]][z>0],-2,2))
    models[f'{best[0]} x{strength}']=z
primary=f'{best[0]} x0.1'
html+=f'<h2>Selected {best[0]}</h2>'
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
