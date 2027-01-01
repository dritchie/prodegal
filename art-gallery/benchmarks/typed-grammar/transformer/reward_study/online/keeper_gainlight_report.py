from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-gainlight'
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
for label,j in [('Selection',val),('Review',blind),('Survey',te)]:
    for shade in [True,False]:
        for vote in [True,False]:
            i=j[gain[j]&(leader[j]<.1)&(dim[j]==shade)&(unanimous[j]==vote)]
            rows.append([label,'Dark' if shade else 'Other','Yes' if vote else 'No',len(i),int(y[i].sum()),int((~y[i]).sum())])
            print('Group',rows[-1])
for title,mask in [('176',unanimous),('Dark only',dim),('Dark unanimous',dim&unanimous),('Other unanimous',~dim&unanimous),('Weak highlights',bright<.25),('Weak unanimous',(bright<.25)&unanimous)]:
    z=leader-.1*(gain&mask)
    models[title]=z
    print('Measures',title,result(z,blind),result(z,te))
primary='Dark unanimous'
html=header+"""<h1>177 · Brightness and encoder disagreement</h1><p>New #165 positives within 0.1 logits of the boundary. Dark means average pixel value below 0.1, weak highlights means the 95th percentile is below 0.25. Unanimous means SigLIP contributes more than TIPS at all five standardized depths. Subtract 0.1 logits for matching gains. Small groups and reused evaluations preclude causal conclusions. Equal FP is retrospective. Hard hits originally scored below 26.9%.</p>"""+table(['Split','Brightness','Unanimous','Count','Hits','FP'],rows)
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
