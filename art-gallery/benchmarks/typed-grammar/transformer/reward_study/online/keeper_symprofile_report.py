from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-symprofile'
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
paint=ops['relief treatment']
late=np.arange(len(p))>=1500
groups=[]
for key in 'mirrorX mirrorY mirrorXY rotate dihedral tile brick glide wallpaper hyperbolic symmetry'.split():
    if key not in ops:continue
    m=ops[key]
    def gap(j):
        a,b=p[j&m],p[j&~m]
        return round(100*(a.mean()-b.mean()),2) if min(len(a),len(b)) else '-'
    diffs=[];weights=[]
    for epoch in [False,True]:
        for relief in [False,True]:
            j=keep&(late==epoch)&(paint==relief)
            if gap(j)!='-':
                diffs.append(gap(j))
                weights.append(min(sum(j&m),sum(j&~m)))
    fp=m&~keep&(p>=.5)
    row=[key,m.sum(),sum(m&keep),sum(m[top]),sum(m[top]&~keep[top]),sum(fp),gap(keep),gap(keep&~late),gap(keep&late),round(np.average(diffs,weights=weights),2) if weights else '-']
    rows.append(row)
    print('Mode',row)
    if sum(m&keep)>=10 and key!='symmetry':groups.append((key,m))
html=header+"""<h1>198 · Symmetry modes in 178</h1><p>Top 50 counts use all 3,000 draws. Gaps are mean keeper probability differences in percentage points with versus without the mode. Adjusted gaps average within archive and relief paint strata weighted by the smaller group count. Modes overlap and presence does not establish causation. Small groups are exploratory. Examples show highest scoring keepers then highest scoring rejected images.</p>"""+table(['Mode','Draws','Keepers','Top 50','FP in top','FP at 50%','Gap','Early','Late','Adjusted'],rows)
sheet=Image.new('RGB',(640,160*len(groups)))
for row,(key,m) in enumerate(groups):
    html+=f'<h2>{key}</h2><article>'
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
