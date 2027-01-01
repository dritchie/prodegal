from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-cutwindow'
out.mkdir(exist_ok=True)
data=np.load(out.parent/'keeper-selectreplay/inputs.npz')
for key in ['s','y','val','te','blind']:np.testing.assert_array_equal(data[key],globals()[key])
leader,later,files=[data[k] for k in ['leader','later','files']]
models={'Original':s,'Peak agree':anchor,'Experiment 165':leader}
neg=val[~y[val]]
rows=[]
for w in [.1,.25,.5,1.]:
    scale=np.where(later,w,1.)
    def estimate(j):
        k=int(cost(s,j))
        x=np.sort(s[j])[::-1]
        d=np.sort(leader[j]/scale[j])[::-1]-x
        return [x[k-1:k+1].mean()+np.median(d[max(0,k-r):k+min(k,r)]) for r in [1,5,10,20,40]]
    rng=np.random.default_rng(170)
    spread=np.quantile([estimate(rng.choice(neg,len(neg))) for _ in range(2000)],[.05,.95],axis=0)
    for r,cut,(lo,hi) in zip([1,5,10,20,40],estimate(neg),spread.T):
        title=f'Window {w} r{r}'
        z=leader-cut*scale
        models[title]=z
        rows.append([title,*np.round([cut,lo,hi],4),cost(z,val),*[int(n) for j in [blind,te] for n in [hits(z,j),cost(z,j),hits(z,j[s[j]<-1])]]])
        if w==.1:print('Measures',rows[-1])
primary='Window 0.1 r20'
html=header+"""<h1>171 · Matching a wider range of negative scores</h1><p>Align selection negative scores by rank. Add the median difference across 2r ranks around the original false positive count to the original midpoint. Divide later recovery logits by the listed factor before ranking and scale their penalty by that factor. Radius 1 reproduces direct calibration. P05 and P95 use 2,000 paired bootstrap samples with windows clipped symmetrically. Frozen 169 replay, reused evaluations, selection seen by the head. Hard recoveries originally scored below 26.9%. Equal FP uses retrospective cutoffs.</p>"""+table(['Rule','Penalty','P05','P95','Selection FP','Review','FP','Hard','Survey','FP','Hard'],rows)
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
