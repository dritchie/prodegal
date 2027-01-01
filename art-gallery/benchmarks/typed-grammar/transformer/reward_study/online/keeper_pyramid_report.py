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
    if not cache.exists():
        values=[]
        for i in ids:
            with Image.open(out.parent/paths[i]) as im:
                im=im.convert('L')
                assert im.size==(900,900)
                var=np.array([np.asarray(im.resize((side,side),Image.Resampling.BOX)).var() for side in [900,300,100,25,5]])
                values.append(np.sqrt(np.maximum(0,-np.diff(var))/max(var[0],1e-8)))
        np.savez(out/'temp.npz',ids=ids,values=values)
        (out/'temp.npz').replace(cache)
    a=np.load(cache)
    np.testing.assert_array_equal(ids,a['ids'])
    bands[ids]=a['values']
assert np.isfinite(bands).all()
for name,d in zip(['Fine','Small','Medium','Broad'],bands.T):
    for weight in [.5,1.]:
        z=base.copy()
        z[blind]+=np.maximum(0,base[blind])*np.expm1(-weight*d)
        assert np.array_equal(z>=0,anchor>=0)
        models[f'{name} {weight:g}']=z
primary='Small 0.5'
html=header+"""<h1>Texture across four scales</h1>
<p>Small 0.5 reduced the newer top 25 relief count from 24 to 22 relative to Block 10. A softly shaded arc rose into the pooled top five, though a concentric triangle still leads. Stronger suppression reduced the newer count to 21 but lost a pooled top-50 keeper.</p><p>Measure grayscale variance lost by box averaging native 900-pixel images down to 300, 100, 25 and 5 pixels in separate passes. Fine, Small, Medium and Broad use successive differences divided by native variance, then square rooted. These approximate scale bands overlap. For positive Block 10 logits, multiply by exp(−weight × band strength). Primary test Small 0.5. All threshold decisions are preserved.</p>
<p>Scoring uses image data only. These are reused blind reviews and scores are uncalibrated. Equal FP and bias-only counts are retrospective. Hard hits started below 26.9%.</p>"""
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
