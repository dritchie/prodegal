from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-depthweight'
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
paint=np.load(out.parent/'keeper-paintcount/inputs.npz')['n']
np.testing.assert_array_equal(paint>0,ops['relief treatment'])
heavy=paint>=3
v=np.maximum(0,base[blind])
weight=np.clip((np.maximum(n,paint)-2)/2,0,1)
counts=np.load(out.parent/'keeper-countdepth/inputs.npz')['counts']
total=counts.sum(2)
np.testing.assert_array_equal(total,[paint,n])
outer=counts[:,:,0]
oldscore=base.copy()
oldscore[blind]-=.5*weight*v
models['204']=oldscore
for name,c in [('Outer only',outer),('Half source',(outer+total)/2),('Protect embedded',total*(outer>0))]:
    z=base.copy()
    z[blind]-=.5*np.clip((c.max(0)-2)/2,0,1)*v
    assert np.array_equal(z>=0,base>=0)
    models[name]=z
    change=z[blind]-oldscore[blind]
    print('Restored',name,[(int((change[m]>0).sum()),round(float((expit(z[blind])-expit(oldscore[blind]))[m].sum()),3)) for m in [keep,~keep]])
primary='Protect embedded'
for name,z in models.items():
    top=np.argsort(-z[blind])
    p=expit(z[blind])
    row=[name,*[round(100*(p[keep&m].mean()-p[keep&~m].mean()),2) for m in [heavy,many]],*[v for k in [10,25,50] for v in [heavy[top[:k]].sum(),many[top[:k]].sum(),keep[top[:k]].sum()]]]
    rows.append(row)
    print('Counts',row)
html=header+"""<h1>208 · Placement-aware compression</h1><p>Use the 204 compression curve with only outer counts, half credit for source counts, or ignore source-only repetitions separately for each operation while preserving the full count when present outside. Examples show increases relative to 204. Gaps compare mean scores within keepers with three or more versus fewer in percentage points. Review only, reused archive. Survey is unchanged reference data. Equal FP retrospective. Hard hits originally below 26.9%.</p>"""+table(['Model','Paint gap','Sym gap',*[f'{label} / {k}' for k in [10,25,50] for label in ['3+ paint','3+ sym','Hits']]],rows)
sheet=Image.new('RGB',(800,320))
for row,title in enumerate(["Higher-scoring keepers","Higher-scoring false positives"]):
    ix=np.flatnonzero((models[primary][blind]>oldscore[blind])&(keep==(row==0)))
    ix=ix[np.argsort(oldscore[blind[ix]]-models[primary][blind[ix]])]
    html+=f'<h2>{primary} · {title}</h2><article>'
    for col,i in enumerate(ix):
        path=paths[i]
        if col<5:sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        print(title,i,keep[i],n[i])
        html+=f'<div><a href="{path}"><img src="{path}"></a>{"Keeper" if keep[i] else "Rejected"} · {paint[i]} paint · {n[i]} symmetries · {expit(oldscore[blind[i]]):.1%} → {expit(models[primary][blind[i]]):.1%}</div>'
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
