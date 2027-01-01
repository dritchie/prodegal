from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-repeat'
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
                x=np.asarray(im.resize((300,300),Image.Resampling.BOX),float)
                grid=x.reshape(100,3,100,3)
                r=grid-grid.mean(axis=(1,3),keepdims=True)
                detail=np.sqrt(r.var()/max(x.var(),1e-8))
                energy=(r*r).mean(axis=(1,3)).reshape(10,10,10,10).mean(axis=(1,3))
                spread=np.sqrt(energy).mean()/max(np.sqrt(energy.mean()),1e-8)
                corr=np.fft.ifft2(abs(np.fft.fft2(r.reshape(x.shape)))**2).real
                corr/=max(corr[0,0],1e-8)
                peak=np.fft.fftshift(corr)
                peak[139:162,139:162]=0
                values.append([detail,detail*spread,peak.max(),detail*spread+peak.max()])
        np.savez(out/'temp.npz',ids=ids,values=values)
        (out/'temp.npz').replace(cache)
    a=np.load(cache)
    np.testing.assert_array_equal(ids,a['ids'])
    bands[ids]=a['values']
assert np.isfinite(bands).all()
for name,d in zip(['Detail','Spread','Repeat','Both'],bands.T):
    for weight in [.5,1.]:
        z=base.copy()
        z[blind]+=np.maximum(0,base[blind])*np.expm1(-weight*d)
        assert np.array_equal(z>=0,anchor>=0)
        models[f'{name} {weight:g}']=z
primary='Both 0.5'
html=header+"""<h1>Repeated patterns and distributed detail</h1>
<p>On 300 pixel grayscale thumbnails subtract nonoverlapping 3 pixel block means. Detail measures residual RMS relative to thumbnail contrast. Spread weights detail by mean tile RMS divided by total RMS across a 10 by 10 grid. Repeat measures peak normalized circular autocorrelation outside the central 23 pixel square. Both adds Spread and Repeat. Multiply positive Block 10 logits by exp(−weight × feature). Circular boundaries can exaggerate tiled repeats. No threshold decisions change.</p>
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
