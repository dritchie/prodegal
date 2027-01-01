from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-gainconsensus'
out.mkdir(exist_ok=True)
data=np.load(out.parent/'keeper-selectreplay/inputs.npz')
for key in ['s','y','val','te','blind']:np.testing.assert_array_equal(data[key],globals()[key])
leader,later,files=[data[k] for k in ['leader','later','files']]
models={'Original':s,'Peak agree':anchor,'Experiment 165':leader}
neg=val[~y[val]]
rows=[]
gain=(leader>=0)&(s<0)
x=enc['parts'].astype(float).reshape(-1,5,2)
def norm(x):return (x-x[val].mean(0))/x[val].std(0)
delta=np.diff(norm(x),axis=2)[:,:,0]
for label,d in [(f"{name} {i}/5",np.sort(sign*delta,axis=1)[:,-i]) for i in [3,4,5] for name,sign in [("TIPS",-1),("SigLIP",1)]]:
    ref=val[gain[val]]
    for q in [.75,.9]:
        limit=max(0.,np.quantile(d[ref],q))
        for penalty in [.1]:
            title=f'{label} {q} {penalty}'
            z=leader-penalty*(gain&(d>limit))
            models[title]=z
            rows.append([title,len(ref),round(limit,3),*[int(n) for j in [val,blind,te] for n in [hits(z,j),cost(z,j),hits(z,j[s[j]<-1])]]])
            print('Measures',rows[-1])
primary='SigLIP 5/5 0.9 0.1'
print("Selected",primary,result(models[primary],blind),result(models[primary],te))
html=header+"""<h1>176 · Persistent directional disagreement among recovered keepers</h1><p>Compare standardized contributions from two encoders across five depths. Require the named encoder to exceed its counterpart by more than the limit at the specified number of depths or more. The limit is the specified quantile of the corresponding ranked difference, floored at zero. Show the unanimous SigLIP rule for visual inspection. It tied for the best selection hits minus false positives and was chosen after reviewing both evaluation sets. The named encoder has the higher relative contribution when its signed difference is positive. Subtract a fixed logit penalty from newly positive scores above the listed disagreement quantile among selection recoveries. Frozen 169 replay, reused evaluations, selection seen by the head. Hard recoveries originally scored below 26.9%. Equal FP uses retrospective cutoffs.</p>"""+table(['Rule','Selection gains','Limit','Selection','FP','Hard','Review','FP','Hard','Survey','FP','Hard'],rows)
stats=[]
for name,z in models.items():
    for n in [10,25,50,100]:
        ix=np.argsort(-z[blind])[:n]
        stats.append([name,n,int(keep[ix].sum()),*[round(100*ops[k][ix].mean(),1) for k in ['relief treatment','symmetry']]])
print('Tail',[row for row in stats if row[0] in (primary,'Experiment 109')])
html+=table(['Model','Top N','Hits','Relief %','Symmetry %'],stats)
survey=[[name,*result(z,te)] for name,z in models.items()]
print('Survey',survey)
html+='<h2>Survey</h2>'+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],survey)+'<h2>Blind reviews</h2>'
for name,z in models.items():print(name,result(z,blind))
u=models[primary][blind]
v=leader[blind]
sheet=Image.new('RGB',(800,480))
for row,(title,mask) in enumerate([('New keepers',keep&(v<0)&(u>=0)),('Lost keepers',keep&(v>=0)&(u<0)),('Removed false positives',~keep&(v>=0)&(u<0))]):
    html+=f'<h2>{title} versus experiment 165 · {mask.sum()}</h2><article>'
    ids=np.flatnonzero(mask)
    for col,i in enumerate(ids[np.argsort(-abs(u[ids]-v[ids]))[:5]]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(v[i]):.2%} → {expit(u[i]):.2%}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
html+=table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],[[k,*result(z,blind)] for k,z in models.items()])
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
z=models[primary]
extra='<h2>Survey comparison at selection cutoff</h2>'
pic=Image.new('RGB',(800,480))

for row,(label,mask) in enumerate([('Survey gains',y&(leader<0)&(z>=0)),('Survey losses',y&(leader>=0)&(z<0)),('Removed survey false positives',~y&(leader>=0)&(z<0))]):
    ix=te[mask[te]]
    extra+=f'<h2>{label} vs experiment 165 · {len(ix)}</h2><article>'
    for col,i in enumerate(ix[np.argsort(-abs(z[ix]-leader[ix]))]):
        path=files[i]
        if col<5:pic.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        extra+=f'<div><a href="{path}"><img src="{path}"></a>{expit(leader[i]):.1%} → {expit(z[i]):.1%}</div>'
    extra+='</article>'
pic.save(out/'changes.jpg')
report=out.parent/(out.name+'.html')
report.write_text(report.read_text().replace('</html>',extra+'</html>'))
