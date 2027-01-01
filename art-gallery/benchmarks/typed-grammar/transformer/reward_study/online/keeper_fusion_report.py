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
out=out.parent/'keeper-fusion'
out.mkdir(exist_ok=True)
x=enc['parts'].astype(float).reshape(-1,5,2)[:,[1,2,3,4,0]]
x=(x-x[val].mean(0))/x[val].std(0)
g=x[:,:,0]-x[:,:,1]
def excess(d):
    return np.clip((d[blind]-d[val].mean())/d[val].std(),0,3)
p=.25*excess(abs(g.mean(1)))
w=.25*excess(abs(np.diff(g,axis=1)).max(1))
d=.5*bands[:,1]
for name,r in [('Texture',d),('Persistent',p),('Combined',p+d),('Half strength',(p+d)/2),('Maximum',np.maximum(p,d)),('Overlap',np.minimum(p,d)),('Swing',w),('Swing and texture',w+d)]:
    z=base.copy()
    z[blind]+=np.maximum(0,base[blind])*np.expm1(-r)
    assert np.array_equal(z>=0,anchor>=0)
    models[name]=z
primary='Combined'
html=header+"""<h1>Combining texture and encoder disagreement</h1>
<p>Scale positive Block 10 logits by exp(−penalty). Combined adds the Small 0.5 texture penalty from <a href="keeper-pyramid.html">58</a> and Persistent 0 from <a href="keeper-reversal.html">61</a>. Maximum takes the larger penalty and Overlap the smaller. Swing substitutes the largest adjacent change in the encoder gap. No threshold decisions change.</p>
<p>Exploratory, reused blind data. Scores are uncalibrated. Equal FP and bias-only are retrospective. Hard hits started below 26.9%.</p>"""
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
