from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-pyramid'
out.mkdir(exist_ok=True)
v=enc['parts'][:,7]
res=v-v[val].mean()-(s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1)
res=np.clip(res/res[val].std(),-2,2)
base=anchor.copy()
base[base>0]*=np.exp(-.25*res[base>0])
models={'Original':s,'Peak agree':anchor,'Block 10':base}
idx=np.flatnonzero(base[blind]>0)
bands=np.zeros((len(blind),4))
for j in range(0,len(idx),32):
    ids=idx[j:j+32]
    cache=out/f'band{j}.npz'
    a=np.load(cache)
    np.testing.assert_array_equal(ids,a['ids'])
    bands[ids]=a['values']
assert np.isfinite(bands).all()
out=out.parent/'keeper-protect'
out.mkdir(exist_ok=True)
x=enc['parts'].astype(float).reshape(-1,5,2)[:,[1,2,3,4,0]]
x=(x-x[val].mean(0))/x[val].std(0)
g=x[:,:,0]-x[:,:,1]
def excess(d):
    return np.clip((d[blind]-d[val].mean())/d[val].std(),0,3)
p=.25*excess(abs(g.mean(1)))
w=.25*excess(abs(np.diff(g,axis=1)).max(1))
d=.5*bands[:,1]
combined=base.copy()
combined[blind]+=np.maximum(0,base[blind])*np.expm1(-p-d)
models['Combined']=combined
bank=np.load(out.parent/'keeper-penheads/scores.npz')
def edit(i,j):
    return bank['d'][:,np.flatnonzero((bank['settings']==[i,j]).all(1)).item()].astype(float)
eligible=(s < -1)&(anchor<0)
ref=val[eligible[val]&~y[val]]
rows=[]
signals={}
for label,arr,excluded in [('Penultimate',np.stack([edit(i,-1) for i in range(12)],1),7),('Final',prior['d'][:,1:],9),('TIPS',np.load(out.parent/'keeper-tipscut/scores.npz')['d'][:,1:],5)]:
    assert arr.shape==(len(s),12)
    x=np.delete(arr,excluded,axis=1)
    x=(x-x[ref].mean(0))/x[ref].std(0)
    signals[label]=x
def rescue(score):
    ratio=-anchor[ref]/np.maximum(score[ref],1e-9)
    scale=np.sort(ratio)[1:3].mean()
    z=combined.copy()
    z[eligible]=np.minimum(.04,anchor[eligible]+scale*np.maximum(score[eligible],0))
    assert cost(z,val)==cost(anchor,val)+2
    return z
x=signals['TIPS'][:,2]
models['TIPS 2']=rescue(x)
single=models['TIPS 2']
pair=rescue(.75*x+.25*signals['Final'][:,3])
models['Pair']=pair
assert result(pair,blind)[:4]==[192,31,8,188]
previous=np.where(std>=np.median(std[ref]),pair,single)
assert result(previous,blind)==[192,31,8,187,169,192,7]
models={'Original':s,'Peak agree':anchor,'Experiment 69':previous}
candidates=(s>=0)&(previous<0)
neg=val[~y[val]]
parts=enc['parts'].reshape(len(s),5,2)
rows=[]
for name,idx in [('All',[0,1,2,3,4]),('Early',[1,2]),('Late',[3,4,0])]:
    scores=parts[:,idx].sum(1)
    for q in [.8,.9,.95]:
        cut=np.quantile(scores[neg],q,axis=0)
        mask=candidates&(scores>=cut).all(1)
        z=previous.copy()
        z[mask]=np.minimum(.04,s[mask])
        assert np.array_equal(np.argsort(-z[blind])[:50],np.argsort(-previous[blind])[:50])
        models[f'{name} {q}']=z
        rows.append([name,q,int(mask[val].sum()),int((mask&y)[val].sum())])
primary='All 0.9'
html=header+"""<h1>Do both encoders support the original prediction?</h1><p>For original positives lost by experiment 69, sum the original linear contributions separately for TIPS and SigLIP. Require both sums above their respective selection reject percentiles. Early uses blocks 4 and 8, Late uses 10, 11 and final. Restore the original logit capped at 0.04. Primary uses all depths at the 90th percentile. These are separate signals from one joint classifier. The original head saw selection. Reviews are reused. Survey includes Block 10 without texture and disagreement reranking. Scores uncalibrated. Equal costs and bias-only retrospective. Hard hits started below 26.9%.</p>"""+table(['Depths','Quantile','Selection restored','Of which keepers'],rows)
survey=[[name,*result(z,te)] for name,z in models.items() if name not in ('Block 10','Combined')]
print('Survey',survey)
html+='<h2>Survey</h2>'+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],survey)+'<h2>Blind reviews</h2>'
for name,z in models.items():print(name,result(z,blind))
u=models[primary][blind]
v=previous[blind]
sheet=Image.new('RGB',(800,480))
for row,(title,mask) in enumerate([('New keepers',keep&(v<0)&(u>=0)),('Lost keepers',keep&(v>=0)&(u<0)),('New false positives',~keep&(v<0)&(u>=0))]):
    html+=f'<h2>{title} versus experiment 69 · {mask.sum()}</h2><article>'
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
