from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-countdepth'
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
def depths(g,d=0):
    if 'graph' in g:
        for node in g['graph']['nodes'].values():
            if node.get('kind')=='source':
                yield from depths(node['genome'],d+1)
            else:
                for key in tags(node):yield key,d
    else:
        for key in tags(g):yield key,d
counts=np.zeros((2,len(graphs),3),int)
for i,g in enumerate(graphs):
    for tag,d in depths(g):
        if tag in ('relief treatment','symmetry'):counts[int(tag=='symmetry'),i,min(d,2)]+=1
np.testing.assert_array_equal(counts.sum(2),[paint,n])
np.savez(out/'inputs.npz',counts=counts)
p=expit(base[blind])
top=np.argsort(-p)[:50]
late=np.arange(len(p))>=1500
groups=[]
for key,c in zip(['Paint','Symmetry'],counts):
    print(key,c.sum(0))
    for k in [1,2,3]:
        for title,mask in [('Outer only',c[:,1:].sum(1)==0),('Source only',c[:,0]==0),('Both',(c[:,0]>0)&(c[:,1:].sum(1)>0))]:
            m=mask&(np.minimum(c.sum(1),3)==k)
            if not m.any():continue
            def avg(j):return round(p[j].mean()*100,1) if j.any() else '-'
            row=[key,k,title,m.sum(),sum(m&keep),sum(m[top]),sum(m[top]&~keep[top]),avg(m&keep),avg(m&keep&~late),avg(m&keep&late)]
            print(row)
            rows.append(row)
            if k==3:groups.append((key+' '+title,m))
html=header+"""<h1>207 · Graph placement in 178</h1><p>Outer counts tags on standalone genomes and non-source nodes of the outer graph. Source counts tags inside embedded source genomes. This is nesting depth, not execution order. Count 3 includes higher counts. Top 50 across 3,000 draws. Means are keeper scores in percent. Small overlapping groups, reused archive and retrospective equal FP. Hard hits originally below 26.9%.</p>"""+table(['Type','Count','Placement','Draws','Keepers','Top','Top FP','Mean','Early','Late'],rows)
sheet=Image.new('RGB',(640,160*len(groups)))
for row,(title,m) in enumerate(groups):
    html+=f'<h2>{title} · three or more</h2><article>'
    for col,k in enumerate([keep,~keep]):
        ids=np.flatnonzero(k&m)
        for c,i in enumerate(ids[np.argsort(-p[ids])[:2]]):
            path=paths[i]
            sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*(2*col+c),160*row))
            html+=f'<div><a href="{path}"><img src="{path}"></a>{"Keeper" if keep[i] else "Rejected"} · {p[i]:.1%}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
primary='178'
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
