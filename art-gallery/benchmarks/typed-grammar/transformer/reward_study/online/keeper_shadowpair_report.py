from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-shadowpair'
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
from scipy.ndimage import gaussian_filter
cand=near&(std>=np.quantile(std[ref],.75))&(gap<=np.median(gap[ref]))
fine=np.load(out.parent/'keeper-ridgetexture/inputs.npz')['fine']
pair=np.full((len(s),2),np.nan)
for i in ev[cand[ev]]:
    path=paths[i-blind[0]] if i>=blind[0] else files[i]
    with Image.open(out.parent/path) as im:
        assert im.size==(900,900)
        a=np.asarray(im.convert('L').resize((225,225)),float)
    residual=a-gaussian_filter(a,8)
    hi=np.maximum(residual,0)
    lo=np.maximum(-residual,0)
    scores=[]
    for r in [2,5,10]:
        v=[]
        for theta in np.arange(16)*np.pi/8:
            dy,dx=np.rint([r*np.sin(theta),r*np.cos(theta)]).astype(int)
            h=hi[10:-10,10:-10]
            l=lo[10+dy:215+dy,10+dx:215+dx]
            v.append((h*l).mean()/max(1e-9,np.sqrt((h*h).mean()*(l*l).mean())))
        scores.append([max(v),max(abs(np.array(v[:8])-v[8:]))])
    pair[i]=np.max(scores,axis=0)
ref=val[cand[val]]
np.savez(out/'inputs.npz',pair=pair)
for name,d in [('Pair',pair[:,0]),('Direction',pair[:,1])]:
    for q in [1,.75,.5]:
        limit=np.quantile(d[ref],q) if q<1 else 1
        for usefine in [False,True]:
            title=f'{name} {q} fine{int(usefine)}'
            z=base+.25*(cand&(d<=limit)&(fine>=np.quantile(fine[ref],.25) if usefine else cand))
            models[title]=z
            fp=(z[blind]>=0)&(base[blind]<0)&~keep
            rows.append([title,round(limit,3),hits(z,val)-hits(base,val),cost(z,val)-cost(base,val),fp.sum(),*[int(ops[k][fp].sum()) for k in ['relief treatment','symmetry']]])
            print('Measures',rows[-1],result(z,blind),result(z,te))
primary='Direction 0.75 fine1'
html=header+"""<h1>186 · Highlight and shadow pairs</h1><p>Measure normalized overlap between positive and negative local luminance residuals at offsets of 2, 5 and 10 pixels across 16 directions at 225 pixels. Pair uses maximum overlap. Direction uses maximum opposite-direction difference. Withhold the 184 lift above each selection quantile. Fine1 also requires 185 fine detail. Added review false positives may contain both operations. Changes relative to 178. Reused evaluations. Equal FP is retrospective. Hard hits originally scored below 26.9%.</p>"""+table(['Rule','Maximum','Selection hits added','Selection FP added','Review FP added','Paint','Symmetry'],rows)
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
