from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-symcompress'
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
n=np.load(out.parent/'keeper-symcount/inputs.npz')['n']
np.testing.assert_array_equal(n>0,ops['symmetry'])
many=n>=3
for factor in [.95,.9,.8,.7,.5]:
    z=base.copy()
    z[blind]-=(1-factor)*many*np.maximum(0,base[blind])
    assert np.array_equal(z>=0,base>=0)
    models[f'Factor {factor}']=z
primary='Factor 0.8'
for name,z in models.items():
    top=np.argsort(-z[blind])
    p=expit(z[blind])
    row=[name,round(100*(p[keep&many].mean()-p[keep&~many].mean()),2),*[v for k in [10,25,50] for v in [many[top[:k]].sum(),keep[top[:k]].sum()]]]
    rows.append(row)
    print('Counts',row)
html=header+"""<h1>201 · Compressing scores for three or more symmetry operations</h1><p>Multiply positive 178 logits by the indicated factor for graphs with three or more symmetry entries. Review-only simulation on reused labels. Survey scores remain unchanged and are reference values. Gap compares keeper probabilities with three or more versus fewer operations in percentage points. Equal FP retrospective. Hard hits originally below 26.9%.</p>"""+table(['Model','Gap','3+ in 10','Hits','3+ in 25','Hits','3+ in 50','Hits'],rows)
sheet=Image.new('RGB',(800,320))
a,b=[np.argsort(-z[blind])[:50] for z in [base,models[primary]]]
for row,(title,ix) in enumerate([('Leaving top 50',a[~np.isin(a,b)]),('Entering top 50',b[~np.isin(b,a)])]):
    html+=f'<h2>{primary} · {title}</h2><article>'
    for col,i in enumerate(ix):
        path=paths[i]
        if col<5:sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        print(title,i,keep[i],n[i])
        html+=f'<div><a href="{path}"><img src="{path}"></a>{"Keeper" if keep[i] else "Rejected"} · {n[i]} symmetries · {expit(base[blind[i]]):.1%} → {expit(models[primary][blind[i]]):.1%}</div>'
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
