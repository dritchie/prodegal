from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-penheads'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
prior=np.load(out.parent/'keeper-headcut/scores.npz')
np.testing.assert_allclose(a['d'][:,1],prior['d'][:,10],atol=.001)
models={'Original':s}
rows=[]
out=out.parent/'keeper-tipsgain'
out.mkdir(exist_ok=True)
t=np.load(out/'scores.npz')
np.testing.assert_array_equal(t['settings'],[1,.75,.5,.25,0])
assert np.isfinite(t['d']).all() and abs(t['e']).max()<.1
np.testing.assert_allclose(t['d'][:,-1],np.load(out.parent/'keeper-tipscut/scores.npz')['d'][:,6],atol=.001)
from keeper_survey import labs
out=out.parent/'keeper-robustcal'
out.mkdir(exist_ok=True)
fam=np.concatenate([labs[3]['oldfam']]+[l['fam'] for l in labs[1:]])[val]
groups,gi=np.unique(fam,return_inverse=True)
rng=np.random.default_rng(837)
parts=[]
for _ in range(100):
    side=rng.permutation(len(groups))[gi]%2
    parts.extend([val[side==j] for j in [0,1]])
base=b+a['d'][:,np.flatnonzero((a['settings']==[7,9]).all(1)).item()]
anchor=base+t['d'][:,-1]
r=base+t['d'][:,2]
def offsets(i):
    scale=(~y[i]).sum()/(~y[val]).sum()
    x,z=[np.sort(v[i[~y[i]]])[::-1].astype(float) for v in [s,anchor]]
    k=round(45*scale)
    d=x-z
    ans=[d[k-1:k+1].mean()]
    for width in [4,10]:
        dist=abs(np.arange(len(d))+.5-k)/(width*scale)
        keep=dist<1
        v=d[keep]
        w=1-dist[keep]
        order=np.argsort(v)
        med=v[order[np.searchsorted(np.cumsum(w[order]),w.sum()/2)]]
        mad=np.median(abs(v-np.median(v)))
        ans.extend([np.average(v,weights=w),med,np.average(np.clip(v,med-2*mad,med+2*mad),weights=w)])
    return ans
labels=['Paired']+[f'{key} {width}' for width in (4,10) for key in ('Triangle','Median','Clipped')]
for label,sh,off in zip(labels,np.array([offsets(i) for i in parts]).T,offsets(val)):
    models[label]=r+off
    u=[]
    for delta in sh:
        z=r+delta
        fp=cost(z,blind)
        u.append([hits(z,blind),fp,hits(z,blind)-at(s,blind,fp),hits(z,te),cost(z,te)])
    u=np.array(u)
    def span(x):return ' / '.join(str(round(v)) for v in np.percentile(x,[5,50,95]))
    rows.append([label,f'{off:.4f}',f'{sh.std():.4f}',*map(span,u.T),sum((u[:,0]>169)&(u[:,1]<=187))])
print(rows)
z=models['Clipped 4']
publish(out,models,z-s,"""<h1>Robust local calibration</h1>
<p>Median 10 preserved 185 blind hits with two fewer false positives than Paired, but lost one survey hit. Clipped 4 recovered a sculpted teal form, lost a faceted spiral, and admitted repetitive floral patterns.</p><p>Estimate the shift from full TIPS head 5 removal, then use it at half strength with SigLIP 7/9 removed and 12 groups. Compare original minus edited rejection scores at equal ranks around the 45-false-positive boundary. Paired averages the two adjacent scores’ differences. Triangle weights decay linearly to zero four or ten ranks away. Median uses those same weights. Clipped caps differences at two median absolute deviations around the weighted median before averaging with triangular weights. Rank widths scale with subset size.</p>
<p>Repeat the same 100 family splits as the previous study. SD measures offset variation across 200 overlapping halves. Counts show 5th, median and 95th percentiles. Δ is extra blind hits over the original at each observed cost. Wins require more than 169 blind hits with at most 187 false positives.</p>"""+table(['Ranks','Full offset','SD','Blind','FP','Δ','Survey','FP','Wins'],rows)+"""<h2>Full selection offsets</h2><p>The primary comparison uses Clipped 4. The original head saw selection images. Reused reviews informed model choice. Equal FP and bias-only comparisons are retrospective. Hard hits started below 26.9%.</p>""")
