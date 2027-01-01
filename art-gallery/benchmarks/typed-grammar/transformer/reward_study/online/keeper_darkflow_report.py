from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-darkflow'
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
unanimous=(delta>0).all(1)
dim=mean<.1
from scipy.ndimage import gaussian_filter
ev=np.r_[val,te,blind]
flow=np.full((len(s),2),np.nan)
for i in ev[dim[ev]&gain[ev]]:
    path=paths[i-blind[0]] if i>=blind[0] else files[i]
    with Image.open(out.parent/path) as im:
        assert im.size==(900,900)
        a=np.asarray(im.convert('L').resize((225,225)),float)
    dy,dx=np.gradient(gaussian_filter(a,1))
    for k,radius in enumerate([3,9]):
        c=gaussian_filter(dx**2-dy**2,radius)
        h=gaussian_filter(2*dx*dy,radius)
        flow[i,k]=np.hypot(c,h).sum()/max(1e-9,(dx**2+dy**2).sum())
ref=val[gain[val]&dim[val]]
for label,j in [('Selection',val),('Review',blind),('Survey',te)]:
    for i in j[gain[j]&dim[j]&(leader[j]<.1)]:
        rows.append([label,int(i),int(y[i]),int(unanimous[i]),*np.round(flow[i],3)])
        print('Group',rows[-1])
models['177']=leader-.1*(gain&~dim&unanimous)
for k,radius in enumerate([3,9]):
    limit=np.median(flow[ref,k])
    print('Limit',radius,len(ref),limit)
    for name,mask in [('All',gain),('Unanimous',unanimous)]:
        title=f'{name} {radius}'
        z=models['177']-.1*(gain&dim&mask&(flow[:,k]<limit))
        models[title]=z
        print('Measures',title,result(z,blind),result(z,te))
primary='Unanimous 3'
html=header+"""<h1>178 · Local orientation coherence</h1><p>Measure energy-weighted structure tensor coherence at two radii on 225 pixel grayscale derivatives of native images. For dark recoveries below the selection median, subtract 0.1 logits in addition to the non-dark rule from 177. Unanimous restricts the dark penalty to SigLIP leading at every depth. Table shows dark recoveries within 0.1 logits of the boundary. The illustrated variant was picked after evaluation. Small samples and reused evaluations. Equal FP is retrospective. Hard hits originally scored below 26.9%.</p>"""+table(['Split','Index','Keeper','Unanimous','Radius 3','Radius 9'],rows)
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
