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
out=out.parent/'keeper-tipsonly'
out.mkdir(exist_ok=True)
x=enc['parts'].astype(float).reshape(-1,5,2)[:,[1,2,3,4,0]]
x=(x-x[val].mean(0))/x[val].std(0)
g=x[:,:,0]-x[:,:,1]
def excess(d):
    return np.clip((d[blind]-d[val].mean())/d[val].std(),0,3)
p=.25*excess(abs(g.mean(1)))
w=.25*excess(abs(np.diff(g,axis=1)).max(1))
d=.5*bands[:,1]
cache=np.load('../../../portable/runtime/mirrors/aerlevsedi/scratch/keeper12088/keeper-featuretransfer/dataset.npz')
np.testing.assert_allclose(cache['s'],s[blind],atol=.0003)
def unit(x):return x/np.linalg.norm(x,axis=-1,keepdims=True)
features=unit(cache['x'].reshape(3000,5,2,768)[:,0].astype(float))
signals={}
rows=[]
for j,(key,col) in enumerate([('TIPS',2)]):
    pair=unit(np.load('../models163/lighting/relief-'+key+'.npy')[:,col].astype(float)).reshape(-1,2,768)
    mid=pair.mean(1)
    delta=unit(pair[:,0]-pair[:,1])
    sim=features[:,j]@unit(mid).T
    contrast=features[:,j]@delta.T
    for n in [5,15,len(mid)]:
        ids=np.argsort(-sim)[:,:n]
        raw=np.take_along_axis(contrast,ids,axis=1).mean(1)
        sig=(raw-raw[:1500].mean())/raw[:1500].std()
        signals.setdefault(n,[]).append(sig)
        m=ops['relief treatment']
        rows.append([key,n,*[round(float(sig[i&m].mean()-sig[i&~m].mean()),3) for i in [np.arange(3000)<1500,np.arange(3000)>=1500]]])
print(rows)
combined=base.copy()
combined[blind]+=np.maximum(0,base[blind])*np.expm1(-p-d)
models['Combined']=combined
for n,values in signals.items():
    proxy=np.clip(values[0],-2,2)
    for a in [0,.05,.1]:
        z=combined.copy()
        v=z[blind]
        z[blind]=v*np.exp(-.1*proxy*(v>0))-a*proxy*np.exp(-(v/.5)**2)
        assert np.isfinite(z).all()
        models[f'TIPS {n} × {a}']=z
primary='TIPS 77 × 0.05'
html=header+"""<h1>TIPS relief correction across 50%</h1>
<p>Average TIPS projections onto normalized relief minus palette directions for the nearest 5, 15 or all 77 matched pairs, using cosine similarity to their midpoints. Standardize on earlier draws without labels and clip to ±2. Multiply positive Combined logits by exp(−0.1 × proxy), then subtract weight × proxy × exp(−(initial logit / 0.5)²). Primary uses 77 pairs and weight 0.05. Reused reviews, uncalibrated scores, retrospective cost comparisons. Hard hits started below 26.9%. Embeddings available only for these 3,000 draws.</p>"""
for name,z in models.items():print(name,result(z,blind))
u=models[primary][blind]
v=combined[blind]
sheet=Image.new('RGB',(800,480))
for row,(title,mask) in enumerate([('New keepers',keep&(v<0)&(u>=0)),('Lost keepers',keep&(v>=0)&(u<0)),('New false positives',~keep&(v<0)&(u>=0))]):
    html+=f'<h2>{title} versus Combined · {mask.sum()}</h2><article>'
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
