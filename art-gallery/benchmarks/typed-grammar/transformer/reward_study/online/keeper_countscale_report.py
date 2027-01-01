from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-countscale'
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
ids=np.flatnonzero((weight>0)&(v>0))
features=[]
for i in ids:
    with Image.open(out.parent/paths[i]) as im:
        assert im.size==(900,900)
        a=np.asarray(im.convert('L').resize((256,256)),float)
    bands=[]
    for _ in range(6):
        b=a.reshape(len(a)//2,2,len(a)//2,2).mean((1,3))
        bands.append((a-b.repeat(2,0).repeat(2,1)).var())
        a=b
    energy=np.r_[bands,a.var()]
    prob=energy/max(energy.sum(),1e-10)
    features.append([-np.sum(prob*np.log(prob+1e-12)),prob[-2:].sum(),np.sqrt(energy.sum())])
features=np.array(features)
np.savez(out/'inputs.npz',ids=ids,features=features)
oldscore=base.copy()
oldscore[blind]-=.5*weight*v
models['204']=oldscore
from scipy.stats import rankdata
entropy,coarse,contrast=[rankdata(d)/len(ids) for d in features.T]
for name,rank in [('Entropy',entropy),('Coarse',coarse),('Balanced',(entropy+contrast)/2)]:
    for t in [.5,1]:
        z=oldscore.copy()
        z[blind[ids]]+=.5*weight[ids]*v[ids]*t*np.maximum(0,2*rank-1)
        assert np.array_equal(z>=0,base>=0)
        models[f'{name} {t}']=z
primary='Balanced 1'
for name,z in models.items():
    top=np.argsort(-z[blind])
    p=expit(z[blind])
    row=[name,*[round(100*(p[keep&m].mean()-p[keep&~m].mean()),2) for m in [heavy,many]],*[v for k in [10,25,50] for v in [heavy[top[:k]].sum(),many[top[:k]].sum(),keep[top[:k]].sum()]]]
    rows.append(row)
    print('Counts',row)
html=header+"""<h1>206 · Multiscale image structure</h1><p>Measure grayscale variance across six successive 2× reductions from 256 pixels and the remaining 4×4 layout. Rank positive repeated-operation draws by entropy of variance shares, coarsest two shares or average entropy and contrast ranks. Restore a fraction of the 204 penalty linearly above median rank up to the listed strength. Compare top 50 turnover against 204. Gaps compare mean scores within keepers with three or more versus fewer in percentage points. Review only, reused archive. Survey is unchanged reference data. Equal FP retrospective. Hard hits originally below 26.9%.</p>"""+table(['Model','Paint gap','Sym gap',*[f'{label} / {k}' for k in [10,25,50] for label in ['3+ paint','3+ sym','Hits']]],rows)
sheet=Image.new('RGB',(800,320))
a,b=[np.argsort(-z[blind])[:50] for z in [oldscore,models[primary]]]
for row,(title,ix) in enumerate([('Leaving top 50',a[~np.isin(a,b)]),('Entering top 50',b[~np.isin(b,a)])]):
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
