from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-symcount'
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
p=expit(base[blind])
top=np.argsort(-p)[:50]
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
counts=[]
for row in json.loads((old/'plan.json').read_text()):
    k,i=row['name'].rsplit('-',1)
    counts.append(list(tags(batch(k)[int(i)]['graph'])).count('symmetry'))
for j,i in json.loads(Path('blind6000/key.json').read_text()):
    counts.append(list(tags(block(i//64,j)[i%64]['g'])).count('symmetry'))
n=np.array(counts)
np.testing.assert_array_equal(n>0,ops['symmetry'])
modes='mirrorX mirrorY mirrorXY rotate dihedral tile brick glide wallpaper hyperbolic'.split()
distinct=sum(ops[k].astype(int) for k in modes)
paint=ops['relief treatment']
late=np.arange(len(p))>=1500
def describe(title,m):
    def avg(mask):return round(100*p[mask].mean(),1) if mask.any() else '-'
    row=[title,m.sum(),sum(m&keep),sum(m[top]),sum(m[top]&~keep[top]),sum(m&~keep&(p>=.5)),avg(m&keep),avg(m&keep&~late),avg(m&keep&late)]
    rows.append(row)
    print(row)
for title,m in [('None',n==0),('One',n==1),('Two',n==2),('Three or more',n>=3),('Repeated one mode',(n>=2)&(distinct==1)),('Mixed modes',distinct>=2)]:
    describe(title,m)
for b in [False,True]:
    for k in range(3):describe(f'Paint {b}, count {k}'+('+' if k==2 else ''),(paint==b)&(np.minimum(n,2)==k))
from itertools import combinations
for a,b in combinations(modes,2):
    m=ops[a]&ops[b]
    if m.sum()>=40:describe(a+' + '+b,m)
html=header+"""<h1>200 · Symmetry counts in 178</h1><p>Count symmetry entries in archived graph descriptions, including repeated modes. Top 50 ranks all 3,000 draws. Scores are average percentages among human keepers. Pair rows overlap and require 40 draws. Small samples and archive differences limit interpretation. Reused evaluations, retrospective equal FP, hard hits originally below 26.9%.</p>"""+table(['Group','Draws','Keepers','Top 50','FP in top','FP','Keeper mean','Early','Late'],rows)
sheet=Image.new('RGB',(800,640))
for row,(title,m) in enumerate([('Multiple keepers',keep&(n>=2)),('Multiple rejected',~keep&(n>=2)),('Single keepers',keep&(n==1)),('Single rejected',~keep&(n==1))]):
    html+=f'<h2>{title}</h2><article>'
    ids=np.flatnonzero(m)
    for col,i in enumerate(ids[np.argsort(-p[ids])[:5]]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{p[i]:.1%} · {n[i]} · {", ".join(k for k in modes if ops[k][i])}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
np.savez(out/'inputs.npz',n=n,distinct=distinct)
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
