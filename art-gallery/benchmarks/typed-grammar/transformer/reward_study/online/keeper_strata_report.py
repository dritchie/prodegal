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
out=out.parent/'keeper-strata'
out.mkdir(exist_ok=True)
x=enc['parts'].astype(float).reshape(-1,5,2)[:,[1,2,3,4,0]]
x=(x-x[val].mean(0))/x[val].std(0)
g=x[:,:,0]-x[:,:,1]
def excess(d):
    return np.clip((d[blind]-d[val].mean())/d[val].std(),0,3)
p=.25*excess(abs(g.mean(1)))
w=.25*excess(abs(np.diff(g,axis=1)).max(1))
d=.5*bands[:,1]
for name,r in [('Combined',p+d),('Double texture',p+2*d),('Fine detail',p+d+bands[:,0]),('Local contrast',p+d+bands[:,2])]:
    z=base.copy()
    z[blind]+=np.maximum(0,base[blind])*np.expm1(-r)
    assert np.array_equal(z>=0,anchor>=0)
    models[name]=z
primary='Double texture'
html=header+"""<h1>Where does the gap between archives arise?</h1>
<p>Use the same image rule across both archives. Starting with <a href="keeper-fusion.html">Combined</a>, double the texture penalty or add the fine or medium band from experiment 58. Primary doubles texture. Only positive logits change. Reused blind data, uncalibrated scores, retrospective cost comparisons. Hard hits started below 26.9%.</p>
<p>For each operation, split the mean keeper score gap into the contribution of differing hit rates, differing mean scores among hits and differing mean scores among misses. Use the average of both groups’ rates and conditional means as weights. Contributions sum to the gap before rounding. These describe associations, not causal effects.</p>"""
for label,i in [('Early',np.arange(1500)),('Late',np.arange(1500,3000))]:
    rows=[]
    for key in ['relief treatment','symmetry']:
        k=i[keep[i]]
        m=ops[key][k]
        for name,z in models.items():
            prob=expit(z[blind[k]])
            def stats(q):
                h=q>=.5
                return np.array([h.mean(),q[h].mean(),q[~h].mean()])
            a,b=stats(prob[m]),stats(prob[~m])
            rate,hi,lo=(a+b)/2
            dr,dh,dl=a-b
            parts=np.array([dr*(hi-lo),rate*dh,(1-rate)*dl])
            assert np.isclose(parts.sum(),prob[m].mean()-prob[~m].mean(),atol=1e-6)
            row=[key,name,m.sum(),(~m).sum(),*np.round(100*np.r_[a[0],b[0],parts,parts.sum()],2)]
            rows.append(row)
            if name==primary: print(label,row)
    html+=f'<h2>{label} keeper score gaps</h2>'+table(['Operation','Model','With','Without','Hit % with','Hit % without','Rate pp','Hits pp','Misses pp','Total pp'],rows)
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
