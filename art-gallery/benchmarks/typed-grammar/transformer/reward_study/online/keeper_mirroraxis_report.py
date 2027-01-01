from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-mirroraxis'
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
parts=enc['parts'][blind].reshape(-1,5,2).sum(1)
a,b=ops['mirrorX'],ops['mirrorY']
only=(a^b)&~ops['mirrorXY']
x=np.column_stack((parts,s[blind],base[blind]-s[blind],100*expit(s[blind]),100*p))
rng=np.random.default_rng(199)
html=header+"""<h1>199 · Mirror axis and encoder contributions</h1><p>Compare Y minus X using exclusive mirror tags, excluding mirrorXY. Other modes can overlap. TIPS and SigLIP columns are original logit contributions. Edit is the additional logit difference from 178. Score gaps in percentage points. Resample images within each axis group 5,000 times for descriptive 95% intervals. Different images, no rotated predictions or causal inference. Reused labels and retrospective equal FP. Hard recoveries originally below 26.9%.</p>"""
for label,mask in [('Keepers',keep),('Early',keep&(np.arange(len(p))<1500)),('Late',keep&(np.arange(len(p))>=1500)),('Rejected',~keep),('All',np.ones_like(keep))]:
    i,j=[np.flatnonzero(mask&only&m) for m in (a,b)]
    def sample(ids):return x[rng.choice(ids,(5000,len(ids)))].mean(1)
    diff=sample(j)-sample(i)
    row=[label,len(i),len(j),*np.round(x[j].mean(0)-x[i].mean(0),3),*np.round(np.quantile(diff[:,-1],[.025,.975]),2)]
    print('Axis',row)
    rows.append(row)
    if label=='Keepers':print('Intervals',np.quantile(diff,[.025,.975],axis=0))
html+=table(['Group','X n','Y n','TIPS','SigLIP','Original','Edit','Original pp','178 pp','Low','High'],rows)
sheet=Image.new('RGB',(800,640))
for row,(title,m) in enumerate([('X keepers',a&keep),('Y keepers',b&keep),('X rejected',a&~keep),('Y rejected',b&~keep)]):
    html+=f'<h2>{title}</h2><article>'
    ids=np.flatnonzero(only&m)
    for col,i in enumerate(ids[np.argsort(-p[ids])[:5]]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(s[blind[i]]):.1%} → {p[i]:.1%}</div>'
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
