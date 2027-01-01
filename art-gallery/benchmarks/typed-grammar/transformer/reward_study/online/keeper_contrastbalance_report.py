from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-contrastbalance'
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
p=enc['parts'].reshape(-1,5,2).sum(1)
u=(p-p[val].mean(0))/p[val].std(0)
gap=abs(u[:,0]-u[:,1])
ref=val[near[val]]
for c in [0,.5,.75]:
    for g in [1,.5,.25]:
        contrast=0 if not c else np.quantile(std[ref],c)
        limit=np.inf if g==1 else np.quantile(gap[ref],g)
        for amount in [.1,.25]:
            title=f'C{c} G{g} L{amount}'
            z=base+amount*(near&(std>=contrast)&(gap<=limit))
            models[title]=z
            rows.append([title,round(contrast,3),round(limit,3),hits(z,val)-hits(base,val),cost(z,val)-cost(base,val)])
            print('Measures',rows[-1],result(z,blind),result(z,te))
primary='C0.75 G0.5 L0.25'
html=header+"""<h1>184 · Contrast and encoder balance</h1><p>Among original 165 scores within 0.25 logits below zero, raise scores from 178 for images above the listed contrast quantile and below the absolute encoder gap quantile. C0 and G1 disable each filter. L gives the logit lift. Quantiles use selection candidates. Standardize total TIPS and SigLIP contributions separately on selection. Reused evaluations informed the hypothesis. Equal FP is retrospective. Hard hits originally scored below 26.9%.</p>"""+table(['Rule','Contrast min','Gap max','Selection hits added','Selection FP added'],rows)
leader=base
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
for row,(title,mask) in enumerate([('New keepers',keep&(v<0)&(u>=0)),('Lost keepers',keep&(v>=0)&(u<0)),('Added false positives',~keep&(v<0)&(u>=0))]):
    html+=f'<h2>{title} versus experiment 178 · {mask.sum()}</h2><article>'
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

for row,(label,mask) in enumerate([('Survey gains',y&(leader<0)&(z>=0)),('Survey losses',y&(leader>=0)&(z<0)),('Added survey false positives',~y&(leader<0)&(z>=0))]):
    ix=te[mask[te]]
    extra+=f'<h2>{label} vs experiment 178 · {len(ix)}</h2><article>'
    for col,i in enumerate(ix[np.argsort(-abs(z[ix]-leader[ix]))]):
        path=files[i]
        if col<5:pic.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        extra+=f'<div><a href="{path}"><img src="{path}"></a>{expit(leader[i]):.1%} → {expit(z[i]):.1%}</div>'
    extra+='</article>'
pic.save(out/'changes.jpg')
report=out.parent/(out.name+'.html')
report.write_text(report.read_text().replace('</html>',extra+'</html>'))
