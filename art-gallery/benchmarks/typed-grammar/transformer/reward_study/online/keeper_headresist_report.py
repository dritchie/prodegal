from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-headresist'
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
r=np.stack(list(bank.values()),axis=1)
floor=np.log(3)
rows=[]
diag=[]
for label,d in [('Resistant',np.sort(r,axis=1)[:,:3].mean(1)),('Uniform',-r.std(1)),('Support',(r<0).mean(1))]:
    j=np.flatnonzero(base[blind]>floor)
    for key in ['relief treatment','symmetry']:
        m=ops[key][j]
        v=d[blind[j]]
        diag.append([label,key,int(m.sum()),int((~m).sum()),round(v[m].mean(),3),round(v[~m].mean(),3)])
    print('Groups',diag)
    ref=d[val[base[val]>0]]
    excess=np.maximum(0,(d-np.median(ref))/ref.std())
    for t in [.25,.75,1.5]:
        z=base-np.maximum(0,base-floor)*(1-np.exp(-t*excess))
        assert np.array_equal(z[base<=floor],base[base<=floor])
        models[f'{label} {t}']=z
primary='Resistant 0.75'
for name,z in models.items():
    for n in [10,25,50]:
        j=np.argsort(-z[blind])[:n]
        rows.append([name,n,keep[j].sum(),*[int(ops[k][j].sum()) for k in ['relief treatment','symmetry']],round(expit(z[blind[j[0]]]),4)])
        if name in ('178',primary):print('Top',rows[-1])
html=header+"""<h1>192 · Resistance to head removal</h1><p>Among 178 scores above 75%, compare mean of the three lowest standardized ablation responses (higher means more resistant), negative response spread and fraction of 24 responses below zero. These are proxies for stability and distributed support. Compress only excess logits above 75% by exp(−strength × positive deviation above the positive selection median in standard deviations). Reused data, simulated adjustments. Equal FP retrospective. Hard hits originally below 26.9%.</p>"""+table(['Measure','Operation','With n','Without n','With mean','Without mean'],diag)+table(['Rule','Top','Hits','Paint','Symmetry','Maximum probability'],rows)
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
    print(next(x for x in metrics if x[0]==primary))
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
