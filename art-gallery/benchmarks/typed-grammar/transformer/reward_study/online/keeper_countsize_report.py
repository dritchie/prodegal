from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-countsize'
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
import gzip,json
from functools import lru_cache
from pathlib import Path
from keeper_opbias import tags
old=Path('keeper_e10_live/direct1750-3620')
@lru_cache(None)
def batch(k):
    return dict(zip(np.load(old/(k+'.npz'))['valid'],json.loads((old/(k+'-graphs.json')).read_text()),strict=True))
@lru_cache(None)
def block(i,j):return json.load(gzip.open(f'blind6000/{i}-{j}.gz'))
def size(g):
    if isinstance(g,list):return sum(map(size,g))
    if isinstance(g,dict):return int(any(k in g for k in ('op','kind','method','treatment')))+sum(map(size,g.values()))
    return 0
graphs=[]
for row in json.loads((old/'plan.json').read_text()):
    k,i=row['name'].rsplit('-',1)
    graphs.append(batch(k)[int(i)]['graph'])
for j,i in json.loads(Path('blind6000/key.json').read_text()):
    graphs.append(block(i//64,j)[i%64]['g'])
np.testing.assert_array_equal([list(tags(g)).count('symmetry') for g in graphs],n)
sizes=np.array(list(map(size,graphs)))
np.savez(out/'inputs.npz',sizes=sizes)
print('Sizes',np.percentile(sizes,[0,25,50,75,100]))
for q in [25,50,75]:
    scale=np.minimum(1,np.percentile(sizes,q)/np.maximum(1,sizes))
    for power in [1,2]:
        z=base.copy()
        z[blind]-=.5*weight*v*scale**power
        assert np.array_equal(z>=0,base>=0)
        models[f'Q{q} power{power}']=z
oldscore=base.copy()
oldscore[blind]-=.5*weight*v
models['204']=oldscore
primary='Q50 power2'
for name,z in models.items():
    top=np.argsort(-z[blind])
    p=expit(z[blind])
    row=[name,*[round(100*(p[keep&m].mean()-p[keep&~m].mean()),2) for m in [heavy,many]],*[v for k in [10,25,50] for v in [heavy[top[:k]].sum(),many[top[:k]].sum(),keep[top[:k]].sum()]]]
    rows.append(row)
    print('Counts',row)
html=header+"""<h1>205 · Graph size and repeated operations</h1><p>Scale the 204 penalty by the indicated graph size percentile divided by image graph size, capped at one and raised to the stated power. Count records with op, kind, method or treatment as a proxy for complexity. Compare top 50 turnover against 204. Gaps compare mean scores within keepers with three or more versus fewer in percentage points. Review only, reused archive. Survey is unchanged reference data. Equal FP retrospective. Hard hits originally below 26.9%.</p>"""+table(['Model','Paint gap','Sym gap',*[f'{label} / {k}' for k in [10,25,50] for label in ['3+ paint','3+ sym','Hits']]],rows)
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
