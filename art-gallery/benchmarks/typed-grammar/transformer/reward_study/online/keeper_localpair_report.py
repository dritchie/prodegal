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
out=out.parent/'keeper-localpair'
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
for j,(key,col) in enumerate([('TIPS',2),('SigLIP2',0)]):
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
for name,r in [('Combined',p+d)]+[(f'Nearest {n} × {a}',p+d+a*np.clip(np.mean(values,0),-2,2)) for n,values in signals.items() for a in [.1,.2]]:
    z=base.copy()
    z[blind]+=np.maximum(0,base[blind])*np.expm1(-r)
    assert np.array_equal(z>=0,anchor>=0)
    models[name]=z
primary='Nearest 15 × 0.1'
html=header+"""<h1>Relief directions by visual similarity</h1>
<p>Find the closest matched render pairs by cosine similarity to each pair midpoint in each encoder. Average projections onto unit relief-minus-palette directions for those pairs. Standardize on early images without votes, average both encoders and clip to ±2. Multiply positive Combined logits by exp(−weight × projection). All 77 pairs serve as the global control. Primary uses 15 neighbors at 0.1. Proxy gaps below are mean differences with versus without relief paint in early standard deviations.</p>"""+table(['Encoder','Neighbors','Early','Late'],rows)+"""<p>Exploratory reused reviews. Uncalibrated scores, retrospective costs. Hard hits started below 26.9%.</p>"""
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
